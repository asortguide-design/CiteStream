import { createServerFn } from "@tanstack/react-start";
import { db } from "@workspace/lib/db/db";
import { brands, brandValueSettings } from "@workspace/lib/db/schema";
import { runStructuredCompletionPrompt } from "@workspace/lib/onboarding";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { CURRENCIES } from "@/lib/money";
import { MAX_MONTHLY_SEARCHES, MAX_VALUE_PER_VISIT } from "@/lib/prompt-value";
import { resolveLookbackRange } from "@/lib/timezone-utils";
import { m } from "@/paraglide/messages";
import { recordActivity } from "@/server/activity";
import { resolveFilteredPrompts } from "@/server/prompt-resolution";
import {
	clearPromptValue,
	ESTIMATE_BATCH,
	estimatePrompt,
	estimateSchema,
	getValueRows,
	getValueSettings,
	savePromptValues,
	unvaluedPrompts,
	usableEstimates,
} from "@/server/value-core";

const valueSchema = z.object({
	promptId: z.uuid(),
	monthlySearches: z.number().int().min(0).max(MAX_MONTHLY_SEARCHES),
	valuePerVisit: z.number().min(0).max(MAX_VALUE_PER_VISIT),
});

export const getPromptValuesFn = createServerFn({ method: "GET" })
	.validator(z.object({ brandId: z.string(), timezone: z.string().default("UTC") }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		const range = resolveLookbackRange("1m", data.timezone);
		const [settings, rows] = await Promise.all([
			getValueSettings(data.brandId),
			getValueRows(data.brandId, { from: range.fromDateStr, to: range.toDateStr, timezone: range.timezone }),
		]);
		return { settings, rows };
	});

export const saveValueSettingsFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string(), currency: z.enum(CURRENCIES), clickRate: z.number().min(0).max(1) }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const { brandId, currency, clickRate } = data;
		await db
			.insert(brandValueSettings)
			.values({ brandId, currency, clickRate })
			.onConflictDoUpdate({
				target: brandValueSettings.brandId,
				set: { currency, clickRate, updatedAt: new Date() },
			});
		await recordActivity(session, { brandId, kind: "value.updated", subject: m.value_settings() });
	});

export const savePromptValuesFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string(), values: z.array(valueSchema).min(1).max(5000) }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const own = new Map((await resolveFilteredPrompts(data.brandId, {})).map((prompt) => [prompt.id, prompt.value]));
		if (data.values.some((value) => !own.has(value.promptId))) throw new Error(m.question_no_longer_tracked());
		if (new Set(data.values.map((value) => value.promptId)).size < data.values.length) {
			throw new Error(m.question_listed_twice());
		}
		const saved = await savePromptValues(data.brandId, data.values, "manual");
		await recordActivity(session, {
			brandId: data.brandId,
			kind: "value.updated",
			subject:
				data.values.length === 1
					? (own.get(data.values[0].promptId) ?? "")
					: m.count_questions({ count: data.values.length }),
		});
		return { saved };
	});

export const clearPromptValueFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string(), promptId: z.uuid() }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		await clearPromptValue(data.brandId, data.promptId);
	});

export const estimatePromptValuesFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string() }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const [open, settings, [brand]] = await Promise.all([
			unvaluedPrompts(data.brandId),
			getValueSettings(data.brandId),
			db
				.select({ name: brands.name, website: brands.website, country: brands.country })
				.from(brands)
				.where(eq(brands.id, data.brandId))
				.limit(1),
		]);
		const batch = open.slice(0, ESTIMATE_BATCH);
		if (!brand || batch.length === 0) return { saved: 0, left: 0 };

		const values = await runStructuredCompletionPrompt(
			estimatePrompt(
				{ ...brand, currency: settings.currency },
				batch.map((prompt) => prompt.value),
			),
			estimateSchema,
		)
			.then((result) =>
				usableEstimates(
					estimateSchema.parse(result.object),
					batch.map((prompt) => prompt.id),
				),
			)
			.catch((error) => {
				console.warn("[prompt-value] estimate failed", error instanceof Error ? error.message : error);
				return [];
			});
		if (values.length === 0) throw new Error(m.estimate_failed());

		const saved = await savePromptValues(data.brandId, values, "estimate");
		await recordActivity(session, {
			brandId: data.brandId,
			kind: "value.updated",
			subject: m.count_questions_estimated({ count: saved }),
		});
		return { saved, left: open.length - saved };
	});
