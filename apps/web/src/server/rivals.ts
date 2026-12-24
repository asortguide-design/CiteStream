import { extractDomain, isGoogleSurfaceUrl } from "@workspace/lib/citations/domain-categories";
import { categorizeDomain, classifyUrl } from "@workspace/lib/citations/domain-lists";
import { db } from "@workspace/lib/db/db";
import { brands, competitors } from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import { type DiscoveredDomain, discoverRivals } from "@/lib/rivals";
import { getCompetitorTotals, getMentionTotals, getPerPromptCitationPages } from "@/lib/rollup-read";
import { resolveLookbackRange } from "@/lib/timezone-utils";
import { m } from "@/paraglide/messages";
import { resolveFilteredPrompts } from "@/server/prompt-resolution";

export interface RivalsState {
	/** Answers in the last 30 days the shares are of. */
	answers: number;
	brand: { name: string; visibility: number | null };
	/** By tracked name; a competitor missing here was never named. */
	visibility: Record<string, number>;
	discovered: DiscoveredDomain[];
}

export async function getRivals(brandId: string, timezoneName: string): Promise<RivalsState> {
	const [[brand], tracked, prompts] = await Promise.all([
		db
			.select({ name: brands.name, website: brands.website, additionalDomains: brands.additionalDomains })
			.from(brands)
			.where(eq(brands.id, brandId)),
		db.select({ domains: competitors.domains }).from(competitors).where(eq(competitors.brandId, brandId)),
		resolveFilteredPrompts(brandId, {}),
	]);
	if (!brand) throw new Error(m.brand_not_found());

	const { timezone, fromDateStr, toDateStr } = resolveLookbackRange("1m", timezoneName);
	const promptIds = prompts.map((prompt) => prompt.id);
	const scope = { brandId, from: fromDateStr, to: toDateStr, timezone, promptIds };
	const [totals, rivals, pages] = await Promise.all([
		getMentionTotals(scope),
		getCompetitorTotals(scope),
		getPerPromptCitationPages(scope),
	]);

	const brandDomains = new Set([brand.website, ...brand.additionalDomains].map(extractDomain).filter(Boolean));
	const rivalDomains = new Set(tracked.flatMap((row) => row.domains.map(extractDomain)).filter(Boolean));
	const share = (runs: number) => (totals.runs > 0 ? runs / totals.runs : 0);
	return {
		answers: totals.runs,
		brand: { name: brand.name, visibility: totals.runs > 0 ? share(totals.brand_mentioned_runs) : null },
		visibility: Object.fromEntries(rivals.map((row) => [row.competitor, share(row.runs)])),
		discovered: discoverRivals(
			pages.filter((page) => !isGoogleSurfaceUrl(page.url)),
			(page) => {
				const known = categorizeDomain(page.domain, brandDomains, rivalDomains);
				// A listed marketplace sells everyone's products, so only an unlisted shop could be a rival.
				if (known === "ecommerce") return "reference";
				return classifyUrl(page.domain, page.url, page.title, brandDomains, rivalDomains);
			},
		),
	};
}
