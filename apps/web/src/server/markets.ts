import { createServerFn } from "@tanstack/react-start";
import type { Market } from "@workspace/config/markets";
import { db } from "@workspace/lib/db/db";
import { brands, prompts } from "@workspace/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { lookbackSchema } from "@/lib/lookback";
import { buildMarkets, type MarketBreakdown } from "@/lib/market-breakdown";
import { getPerPromptDailyCompetitors, getPerPromptRunStats } from "@/lib/rollup-read";
import { resolveBrandWindow } from "@/server/brand-window";
import { resolveFilteredPrompts } from "@/server/prompt-resolution";

export interface MarketsResponse extends MarketBreakdown {
	brandName: string;
	brandMarket: Market;
}

export const getMarketsFn = createServerFn({ method: "GET" })
	.validator(
		z.object({
			brandId: z.string(),
			lookback: lookbackSchema.default("1m"),
			model: z.string().optional(),
			tags: z.string().optional(),
			timezone: z.string().default("UTC"),
		}),
	)
	.handler(async ({ data }): Promise<MarketsResponse> => {
		await requireBrandSession(data.brandId);

		const [[brand], rows, inScope, window] = await Promise.all([
			db
				.select({ name: brands.name, country: brands.country, language: brands.language })
				.from(brands)
				.where(eq(brands.id, data.brandId))
				.limit(1),
			db
				.select({
					id: prompts.id,
					value: prompts.value,
					parentId: prompts.parentId,
					country: prompts.country,
					language: prompts.language,
					city: prompts.city,
				})
				.from(prompts)
				.where(and(eq(prompts.brandId, data.brandId), eq(prompts.enabled, true))),
			resolveFilteredPrompts(data.brandId, { tags: data.tags }),
			resolveBrandWindow(data.brandId, data.lookback, data.timezone),
		]);
		if (!brand) throw new Error("Brand not found");

		const kept = new Set(inScope.map((prompt) => prompt.id));
		const scope = {
			brandId: data.brandId,
			from: window.fromDateStr,
			to: window.toDateStr,
			timezone: window.timezone,
			model: data.model,
			promptIds: [...kept],
		};
		const [stats, competitors] = await Promise.all([getPerPromptRunStats(scope), getPerPromptDailyCompetitors(scope)]);
		const brandMarket = { country: brand.country, language: brand.language };
		return {
			brandName: brand.name,
			brandMarket,
			...buildMarkets({
				brand: brandMarket,
				prompts: rows.filter((row) => kept.has(row.id)),
				stats,
				competitors,
			}),
		};
	});
