import type {
	BacklinkData,
	KeywordData,
	KeywordMonth,
	RankedKeyword,
	ReferringDomain,
} from "@workspace/lib/search-data/types";

/** Whether every keyword the site ranks for is in the list, without which absence says nothing. */
const listsAllKeywords = (data: KeywordData) => data.keywords.length >= data.total;
export const listsAllDomains = (data: BacklinkData) => data.referringDomains.length >= data.domains;

export interface KeywordRow extends RankedKeyword {
	/** Places gained since the check before; negative when lost, null when it can't be compared. */
	change: number | null;
	isNew: boolean;
	/** Times AI answers cited the ranking page; null when the source doesn't name the page. */
	cited: number | null;
	/** Where the brand itself ranks, when the list is a competitor's. */
	ownPosition: number | null;
}

export interface KeywordMovement {
	up: number;
	down: number;
	/** Null when either list is only part of the picture. */
	entered: number | null;
	left: number | null;
}

const keyOf = (row: { keyword: string }) => row.keyword.toLowerCase();

export function compareKeywords(now: KeywordData, before: KeywordData | null) {
	const past = new Map((before?.keywords ?? []).map((row) => [keyOf(row), row.position]));
	const knowsPast = before !== null && listsAllKeywords(before);
	const rows = now.keywords.map((row) => {
		const position = past.get(keyOf(row));
		return {
			...row,
			change: position === undefined ? null : Math.round(position) - Math.round(row.position),
			isNew: knowsPast && position === undefined,
		};
	});
	const present = new Set(now.keywords.map(keyOf));
	const movement: KeywordMovement | null = before && {
		up: rows.filter((row) => (row.change ?? 0) > 0).length,
		down: rows.filter((row) => (row.change ?? 0) < 0).length,
		entered: knowsPast ? rows.filter((row) => row.isNew).length : null,
		left: listsAllKeywords(now) ? [...past.keys()].filter((key) => !present.has(key)).length : null,
	};
	return { rows, movement };
}

const HISTORY_KEPT = 60;

/** The months already known, with this check standing for its own month. */
export function extendHistory(past: KeywordMonth[], now: KeywordData, month: string): KeywordMonth[] {
	const months = new Map([...past, ...now.history].map((entry) => [entry.month, entry]));
	months.set(month, { month, total: now.total, topTen: now.topTen, visits: now.visits ?? 0 });
	return [...months.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-HISTORY_KEPT);
}

const isWithin = (domain: string, site: string) => domain === site || domain.endsWith(`.${site}`);
/** `blog.site.com` and `site.com` are the same site to someone asking for a link. */
export const sameSite = (a: string, b: string) => isWithin(a, b) || isWithin(b, a);

export interface CitedDomain {
	domain: string;
	citations: number;
}

/** Sites AI answers cite that don't link to the brand, most cited first. */
export function citedWithoutLink(
	cited: CitedDomain[],
	linking: ReferringDomain[],
	excluded: string[],
	limit: number,
): CitedDomain[] {
	return cited
		.filter(
			({ domain }) => ![...excluded, ...linking.map((site) => site.domain)].some((site) => sameSite(domain, site)),
		)
		.sort((a, b) => b.citations - a.citations)
		.slice(0, limit);
}

export const SEARCH_PROVIDERS = ["search_console", "dataforseo"] as const;
/** What a brand can turn on or off. Imported files belong to the free one. */
export type SearchProvider = (typeof SEARCH_PROVIDERS)[number];

export interface SearchView {
	/** A competitor's site; the brand's own is the default. */
	site?: string;
	/** Which source to show when both are on. */
	from?: SearchProvider;
}

export const searchView = (search: Record<string, unknown>): SearchView => ({
	site: typeof search.site === "string" ? search.site : undefined,
	from: SEARCH_PROVIDERS.find((provider) => provider === search.from),
});
