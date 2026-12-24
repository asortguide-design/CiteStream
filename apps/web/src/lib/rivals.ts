import type { CitationCategory } from "@workspace/lib/citations/domain-categories";

export interface CitedDomainPage {
	prompt_id: string;
	domain: string;
	url: string;
	title: string | null;
	count: number;
}

export interface DiscoveredDomain {
	domain: string;
	/** A starting name, from the domain itself. */
	name: string;
	citations: number;
	questions: number;
	/** Its most cited page. */
	page: { url: string; title: string | null };
}

export const MIN_CITATIONS = 5;
export const MIN_QUESTIONS = 2;
const MAX_DISCOVERED = 8;

/** Shops and company sites. Review sites, news, forums and the like get cited without being anyone's rival. */
const COULD_BE_A_RIVAL: ReadonlySet<CitationCategory> = new Set(["other", "ecommerce"]);

export function nameFromDomain(domain: string): string {
	const label = domain.replace(/^www\./, "").split(".")[0];
	return label
		.split("-")
		.filter(Boolean)
		.map((word) => word[0].toUpperCase() + word.slice(1))
		.join(" ");
}

/** Untracked domains AI cites often, for several questions, mostly through pages that read like a company's own. */
export function discoverRivals(
	pages: CitedDomainPage[],
	categoryOf: (page: CitedDomainPage) => CitationCategory,
): DiscoveredDomain[] {
	const byDomain = new Map<
		string,
		{ total: number; rival: number; prompts: Set<string>; pages: Map<string, CitedDomainPage> }
	>();
	for (const page of pages) {
		const domain = page.domain.replace(/^www\./, "");
		const seen = byDomain.get(domain) ?? { total: 0, rival: 0, prompts: new Set(), pages: new Map() };
		seen.total += page.count;
		if (COULD_BE_A_RIVAL.has(categoryOf(page))) seen.rival += page.count;
		seen.prompts.add(page.prompt_id);
		const before = seen.pages.get(page.url);
		seen.pages.set(page.url, { ...page, count: page.count + (before?.count ?? 0) });
		byDomain.set(domain, seen);
	}
	return [...byDomain]
		.filter(([, d]) => d.total >= MIN_CITATIONS && d.prompts.size >= MIN_QUESTIONS && d.rival / d.total > 0.5)
		.map(([domain, d]) => {
			const [top] = [...d.pages.values()].sort((a, b) => b.count - a.count);
			return {
				domain,
				name: nameFromDomain(domain),
				citations: d.total,
				questions: d.prompts.size,
				page: { url: top.url, title: top.title },
			};
		})
		.sort((a, b) => b.citations - a.citations)
		.slice(0, MAX_DISCOVERED);
}
