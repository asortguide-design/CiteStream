import type { Backlink, RankedKeyword, ReferringDomain, SearchKind } from "@workspace/lib/search-data/types";
import {
	type AnchorText,
	type BacklinkData,
	type KeywordData,
	MAX_ANCHORS,
	MAX_DOMAINS,
	MAX_KEYWORDS,
	MAX_LINKS,
	type SearchData,
} from "@workspace/lib/search-data/types";
import { fromCsvCell, parseCsv } from "@/lib/csv";
import { parseAmount } from "@/lib/prompt-value";

export const MAX_SEARCH_ROWS = 50_000;

export type SearchCsvProblem = "bad_position" | "bad_link";

export interface SearchCsvResult {
	fileProblem: "empty" | "missing_columns" | "too_many_rows" | null;
	data: SearchData | null;
	errors: { line: number; problem: SearchCsvProblem; value: string }[];
}

/** Headers as Google Search Console, Ahrefs and Semrush write them, once lower-cased. */
const KEYWORD_COLUMNS = {
	keyword: ["top queries", "query", "queries", "keyword"],
	position: ["position", "current position", "average position", "avg position"],
	clicks: ["clicks"],
	impressions: ["impressions"],
	volume: ["volume", "search volume"],
	difficulty: ["difficulty", "keyword difficulty", "kd"],
	cpc: ["cpc", "cpc usd"],
	url: ["url", "current url", "page"],
	visits: ["traffic", "organic traffic", "current organic traffic"],
};

const BACKLINK_COLUMNS = {
	url: ["linking page", "referring page url", "source url"],
	site: ["site", "referring domain", "domain", "source domain"],
	links: ["linking pages", "links to target", "backlinks", "dofollow links"],
	title: ["referring page title", "source title"],
	target: ["target url", "target page"],
	anchor: ["anchor", "anchor text"],
	nofollow: ["nofollow"],
	strength: ["domain rating", "page ascore", "domain ascore"],
	firstSeen: ["first seen"],
	lastSeen: ["last crawled", "last seen"],
};

const headerName = (cell: string) =>
	cell
		.toLowerCase()
		.replace(/[^a-z]+/g, " ")
		.trim();

type Cells<T> = Record<keyof T, string>;

function reader<T extends Record<string, string[]>>(header: string[], columns: T) {
	const names = header.map(headerName);
	const at = Object.fromEntries(
		Object.entries(columns).map(([key, options]) => [key, names.findIndex((name) => options.includes(name))]),
	) as Record<keyof T, number>;
	return {
		has: (key: keyof T) => at[key] >= 0,
		read: (line: string[]) =>
			Object.fromEntries(Object.keys(columns).map((key) => [key, fromCsvCell(line[at[key]] ?? "").trim()])) as Cells<T>,
	};
}

const whole = (raw: string) => {
	const value = parseAmount(raw);
	return value === null ? null : Math.round(value);
};
const outOf100 = (raw: string) => {
	const value = parseAmount(raw);
	return value === null ? null : Math.min(100, value);
};
const clip = (raw: string, max: number) => raw.slice(0, max) || null;

function toKeyword(cells: Cells<typeof KEYWORD_COLUMNS>): RankedKeyword | null {
	const position = parseAmount(cells.position);
	if (!position) return null;
	return {
		keyword: cells.keyword.slice(0, 400),
		position,
		volume: whole(cells.volume),
		difficulty: outOf100(cells.difficulty),
		intent: null,
		cpc: parseAmount(cells.cpc),
		url: clip(cells.url, 2000),
		visits: parseAmount(cells.visits),
		clicks: whole(cells.clicks),
		impressions: whole(cells.impressions),
	};
}

const demand = (row: RankedKeyword) => row.volume ?? row.impressions ?? 0;

/** One entry per keyword, most searched first. */
export function keywordData(rows: RankedKeyword[]): KeywordData {
	const best = new Map<string, RankedKeyword>();
	for (const row of rows) {
		const key = row.keyword.toLowerCase();
		const current = best.get(key);
		if (!current || row.position < current.position) best.set(key, row);
	}
	const keywords = [...best.values()].sort((a, b) => demand(b) - demand(a) || a.position - b.position);
	const estimated = keywords.filter((row) => row.visits !== null);
	return {
		version: 1,
		kind: "keywords",
		total: keywords.length,
		// An average of 3.4 is shown as 3, so it has to count as 3.
		topThree: keywords.filter((row) => Math.round(row.position) <= 3).length,
		topTen: keywords.filter((row) => Math.round(row.position) <= 10).length,
		visits: estimated.length > 0 ? estimated.reduce((sum, row) => sum + (row.visits ?? 0), 0) : null,
		keywords: keywords.slice(0, MAX_KEYWORDS),
		history: [],
	};
}

const isoDay = (raw: string) => {
	const day = /^\d{4}-\d{2}-\d{2}/.exec(raw)?.[0];
	return day && !Number.isNaN(Date.parse(day)) ? day : null;
};

function pageOf(raw: string): { url: string; domain: string } | null {
	try {
		const url = new URL(raw);
		if (!/^https?:$/.test(url.protocol)) return null;
		return { url: raw.slice(0, 2000), domain: url.hostname.replace(/^www\./, "").slice(0, 255) };
	} catch {
		return null;
	}
}

const isDomain = (raw: string) => /^[^\s/:@]+\.[^\s/:@]+$/.test(raw);

function toLink(cells: Cells<typeof BACKLINK_COLUMNS>): Backlink | null {
	const page = pageOf(cells.url);
	if (!page) return null;
	return {
		...page,
		title: clip(cells.title, 500),
		target: clip(cells.target, 2000),
		anchor: clip(cells.anchor, 500),
		dofollow: /^(true|false)$/i.test(cells.nofollow) ? cells.nofollow.toLowerCase() === "false" : null,
		strength: outOf100(cells.strength),
		firstSeen: isoDay(cells.firstSeen),
		lastSeen: isoDay(cells.lastSeen),
		state: "live",
	};
}

const earlier = (a: string | null, b: string | null) => (a && b ? (a < b ? a : b) : (a ?? b));

function anchorsOf(links: Backlink[]): AnchorText[] {
	const anchors = new Map<string, { links: number; domains: Set<string> }>();
	for (const { anchor, domain } of links) {
		if (anchor === null) continue;
		const current = anchors.get(anchor) ?? { links: 0, domains: new Set() };
		current.links++;
		current.domains.add(domain);
		anchors.set(anchor, current);
	}
	return [...anchors]
		.map(([text, { links: count, domains }]) => ({ text, links: count, domains: domains.size }))
		.sort((a, b) => b.links - a.links)
		.slice(0, MAX_ANCHORS);
}

function backlinkData(links: Backlink[], sites: ReferringDomain[] | null): BacklinkData {
	const domains = new Map<string, ReferringDomain>();
	for (const site of sites ??
		links.map(({ domain, strength, firstSeen }) => ({ domain, links: 1, strength, firstSeen }))) {
		const current = domains.get(site.domain);
		if (!current) domains.set(site.domain, { ...site });
		else {
			current.links += site.links;
			current.strength = Math.max(current.strength ?? 0, site.strength ?? 0) || current.strength;
			current.firstSeen = earlier(current.firstSeen, site.firstSeen);
		}
	}
	const newest = [...links].sort((a, b) =>
		(b.firstSeen ?? b.lastSeen ?? "").localeCompare(a.firstSeen ?? a.lastSeen ?? ""),
	);
	return {
		version: 1,
		kind: "backlinks",
		total: sites ? null : links.length,
		domains: domains.size,
		strength: null,
		links: newest.slice(0, MAX_LINKS),
		referringDomains: [...domains.values()].sort((a, b) => b.links - a.links).slice(0, MAX_DOMAINS),
		anchors: anchorsOf(links),
		months: [],
	};
}

type Errors = SearchCsvResult["errors"];

function readKeywords(header: string[], lines: string[][], errors: Errors): KeywordData | null {
	const columns = reader(header, KEYWORD_COLUMNS);
	if (!columns.has("keyword") || !columns.has("position")) return null;
	const rows = lines.flatMap((line, index) => {
		const cells = columns.read(line);
		if (!cells.keyword) return [];
		const row = toKeyword(cells);
		if (!row) errors.push({ line: index + 2, problem: "bad_position", value: cells.position });
		return row ?? [];
	});
	return keywordData(rows);
}

function readBacklinks(header: string[], lines: string[][], errors: Errors): BacklinkData | null {
	const columns = reader(header, BACKLINK_COLUMNS);
	if (columns.has("url")) {
		const links = new Map<string, Backlink>();
		for (const [index, line] of lines.entries()) {
			const cells = columns.read(line);
			const link = toLink(cells);
			if (!link) errors.push({ line: index + 2, problem: "bad_link", value: cells.url });
			else links.set(`${link.url} ${link.target}`, link);
		}
		return backlinkData([...links.values()], null);
	}
	if (!columns.has("site")) return null;
	const sites: ReferringDomain[] = [];
	for (const [index, line] of lines.entries()) {
		const cells = columns.read(line);
		const domain = cells.site.toLowerCase().replace(/^www\./, "");
		if (!isDomain(domain)) errors.push({ line: index + 2, problem: "bad_link", value: cells.site });
		else {
			sites.push({
				domain: domain.slice(0, 255),
				links: whole(cells.links) ?? 1,
				strength: outOf100(cells.strength),
				firstSeen: isoDay(cells.firstSeen),
			});
		}
	}
	return backlinkData([], sites);
}

export function readSearchCsv(kind: SearchKind, text: string): SearchCsvResult {
	const result: SearchCsvResult = { fileProblem: null, data: null, errors: [] };
	const [header, ...lines] = parseCsv(text);
	if (!header || lines.length === 0) return { ...result, fileProblem: "empty" };
	if (lines.length > MAX_SEARCH_ROWS) return { ...result, fileProblem: "too_many_rows" };
	const read = kind === "keywords" ? readKeywords : readBacklinks;
	const data = read(header, lines, result.errors);
	return data ? { ...result, data } : { ...result, fileProblem: "missing_columns" };
}

/** What was read, whichever list the file held. */
export const rowsIn = (data: SearchData) => (data.kind === "keywords" ? data.total : (data.total ?? data.domains));
