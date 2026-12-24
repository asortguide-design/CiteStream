import { db } from "@workspace/lib/db/db";
import { brands, prompts } from "@workspace/lib/db/schema";
import { assertAllowed, assertPromptSaveAllowed, decidePromptCap, withQuotaLock } from "@workspace/lib/entitlements";
import { computeSystemTags } from "@workspace/lib/tag-utils";
import { eq } from "drizzle-orm";
import { cityKey, cityVariants } from "@/lib/city-variants";
import { createMultiplePromptJobSchedulers } from "@/lib/job-scheduler";
import { variantGroupOf } from "@/lib/prompt-variants";
import { m } from "@/paraglide/messages";
import { settleVariantParents } from "@/server/prompt-parents";

interface TrackCities {
	promptIds: string[];
	cities: string[];
	inWording: boolean;
}

/** Adds each question as its own prompt for each city, beside the original it's compared with. */
export async function trackCities(brandId: string, input: TrackCities): Promise<string[]> {
	const [brand] = await db.select().from(brands).where(eq(brands.id, brandId));
	if (!brand) throw new Error(m.brand_not_found());

	const added = await withQuotaLock(brand.organizationId, async (tx) => {
		const existing = await tx.select().from(prompts).where(eq(prompts.brandId, brandId));
		const byId = new Map(existing.map((prompt) => [prompt.id, prompt]));
		const asked = new Set(existing.flatMap((row) => (row.city ? cityKey(variantGroupOf(row), row.city) : [])));
		const sources = [...new Set(input.promptIds)].flatMap((id) => byId.get(id) ?? []).filter((prompt) => !prompt.city);
		if (sources.length === 0) throw new Error(m.pick_a_question_first());

		const variants = cityVariants(sources, input.cities, input.inWording, (id, city) => {
			const source = byId.get(id);
			if (!source) return true;
			const key = cityKey(variantGroupOf(source), city);
			// Two wordings of one question would otherwise both be added for the same city.
			if (asked.has(key)) return true;
			asked.add(key);
			return false;
		});
		if (variants.length === 0) return [];
		assertAllowed(decidePromptCap(existing.length, variants.length));
		await assertPromptSaveAllowed(brand.organizationId, { prompts: variants.length, premiumPairings: 0 }, tx);

		const savedAt = Date.now();
		const inserted = await tx
			.insert(prompts)
			.values(
				variants.flatMap(({ sourceId, city, value }, index) => {
					const source = byId.get(sourceId);
					if (!source) return [];
					return {
						brandId,
						value,
						city,
						parentId: variantGroupOf(source),
						country: source.country,
						language: source.language,
						tags: source.tags,
						systemTags: computeSystemTags(value, brand.name, brand.website),
						createdAt: new Date(savedAt + index),
					};
				}),
			)
			.returning({ id: prompts.id });
		await settleVariantParents(tx, brandId);
		return inserted.map((row) => row.id);
	});

	// Outside the transaction: the worker's scheduler picks up any that fail to queue.
	if (added.length > 0) await createMultiplePromptJobSchedulers(added);
	return added;
}
