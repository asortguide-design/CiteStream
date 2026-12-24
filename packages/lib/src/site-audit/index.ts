import { type ExternalResponse, fetchExternal } from "../fetch-external";
import { readPage } from "./page";
import { isAllowed, parseRobots, type Robots } from "./robots";
import { type Evidence, scoreAudit } from "./score";
import { type AuditResult, type CheckedPage, CRAWLERS, type CrawlerAccess, type PageState } from "./types";

export * from "./score";
export * from "./types";

export type FetchPage = (
	url: string,
	options: { headers?: Record<string, string>; signal?: AbortSignal; maxBytes: number; followRedirect?: boolean },
) => Promise<ExternalResponse>;

const TOTAL_MS = 24_000;
const PAGE_MS = 8_000;
const FILE_MS = 5_000;
const MAX_REDIRECTS = 5;
const MAX_PAGE_BYTES = 1_500_000;
const MAX_FILE_BYTES = 2_000_000;
/** Google reads the first 500 KiB of robots.txt and ignores the rest. */
const MAX_ROBOTS_BYTES = 512_000;
const PAGES_AT_ONCE = 3;
export const MAX_PAGES = 10;
const NOT_A_PAGE = /\.(jpe?g|png|gif|svg|webp|avif|ico|css|js|mjs|json|xml|txt|zip|gz|mp[34]|webm|woff2?|pdf)$/i;

const HEADERS = {
	"user-agent": "Mozilla/5.0 (compatible; CiteStream-SiteHealth/1.0)",
	accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
	"accept-language": "en;q=0.9,*;q=0.5",
};

export class SiteUnreachableError extends Error {
	constructor(
		readonly url: string,
		/** Where the homepage sends visitors, when that isn't one of the brand's domains. */
		readonly redirectsTo: string | null,
	) {
		super(redirectsTo ? `${url} redirects to ${redirectsTo}` : `${url} did not answer`);
		this.name = "SiteUnreachableError";
	}
}

const bare = (host: string) =>
	host
		.toLowerCase()
		.replace(/^www\./, "")
		.replace(/\.$/, "");

/** Only the brand's own domains and their subdomains, on the ordinary web ports. */
export function ownSite(domains: string[]): (url: string) => boolean {
	const own = domains.map(bare).filter((domain) => domain.includes("."));
	return (value) => {
		try {
			const url = new URL(value);
			if (!["http:", "https:"].includes(url.protocol) || url.port !== "" || url.username || url.password) return false;
			const host = bare(url.hostname);
			return own.some((domain) => host === domain || host.endsWith(`.${domain}`));
		} catch {
			return false;
		}
	};
}

type Fetched =
	| { kind: "response"; url: string; status: number; headers: ExternalResponse["headers"]; body: string; ms: number }
	| { kind: "offsite"; to: string }
	| { kind: "failed" };

interface Reach {
	fetch: FetchPage;
	isOwn: (url: string) => boolean;
	deadline: AbortSignal;
}

async function get(reach: Reach, start: string, limits: { ms: number; maxBytes: number }): Promise<Fetched> {
	const signal = AbortSignal.any([reach.deadline, AbortSignal.timeout(limits.ms)]);
	const began = performance.now();
	let url = start;
	try {
		for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
			if (!reach.isOwn(url)) return { kind: "offsite", to: url };
			const response = await reach.fetch(url, {
				headers: HEADERS,
				signal,
				maxBytes: limits.maxBytes,
				followRedirect: false,
			});
			const location = [response.headers.location].flat()[0];
			if (response.status < 300 || response.status >= 400 || !location) {
				if (response.status === 0) return { kind: "failed" };
				return { kind: "response", url, ...response, ms: Math.round(performance.now() - began) };
			}
			url = new URL(location, url).href;
		}
	} catch {
		return { kind: "failed" };
	}
	return { kind: "failed" };
}

const opened = (fetched: Fetched): fetched is Extract<Fetched, { kind: "response" }> =>
	fetched.kind === "response" && fetched.status >= 200 && fetched.status < 300;

async function readRobots(reach: Reach, origin: string): Promise<{ state: AuditResult["robots"]; robots: Robots }> {
	const none: Robots = { groups: [], sitemaps: [] };
	const file = await get(reach, `${origin}/robots.txt`, { ms: FILE_MS, maxBytes: MAX_ROBOTS_BYTES });
	// RFC 9309 2.3.1: a missing file allows everything, one that can't be read blocks everything.
	const down = file.kind === "failed" || (file.kind === "response" && (file.status >= 500 || file.status === 429));
	if (opened(file)) return { state: "found", robots: parseRobots(file.body) };
	return { state: down ? "unreachable" : "missing", robots: none };
}

const decodeXml = (text: string) =>
	text
		.replace(/^<!\[CDATA\[|\]\]>$/g, "")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&(apos|#39);/g, "'")
		.replace(/&amp;/g, "&")
		.trim();

export function readSitemap(xml: string): { index: boolean; urls: string[] } | null {
	if (!/<(\w+:)?(urlset|sitemapindex)[\s>]/i.test(xml)) return null;
	const urls = [...xml.matchAll(/<(?:\w+:)?loc>([^<]*(?:<!\[CDATA\[[^\]]*\]\]>)?)\s*<\//gi)].map((match) =>
		decodeXml(match[1].trim()),
	);
	return { index: /<(\w+:)?sitemapindex[\s>]/i.test(xml), urls: urls.filter(Boolean) };
}

async function findSitemap(reach: Reach, origin: string, named: string[]) {
	const listed = named.filter(reach.isOwn);
	const url = listed[0] ?? `${origin}/sitemap.xml`;
	const limits = { ms: FILE_MS, maxBytes: MAX_FILE_BYTES };
	const file = await get(reach, url, limits);
	const parsed = opened(file) ? readSitemap(file.body) : null;
	if (!parsed) {
		const state = listed.length > 0 || opened(file) ? ("broken" as const) : ("missing" as const);
		return { sitemap: { state, url: listed[0] ?? null, pages: 0 }, urls: [] };
	}
	if (!parsed.index) return { sitemap: { state: "found" as const, url, pages: parsed.urls.length }, urls: parsed.urls };
	const children = await Promise.all(parsed.urls.slice(0, 2).map((child) => get(reach, child, limits)));
	const urls = children.flatMap((child) => (opened(child) ? (readSitemap(child.body)?.urls ?? []) : []));
	return { sitemap: { state: "found" as const, url, pages: urls.length }, urls };
}

/** One key for the spellings of a page that a visitor would call the same. */
function pageKey(value: string): string | null {
	try {
		const url = new URL(value);
		return `${bare(url.hostname)}${url.pathname.replace(/\/+$/, "") || "/"}${url.search}`;
	} catch {
		return null;
	}
}

const depth = (url: string) => new URL(url).pathname.split("/").filter(Boolean).length;

/** Pages AI already cites come first, then the sitemap from the top down, then the homepage's own links. */
export function choosePages(input: { home: string; cited: string[]; sitemap: string[]; links: string[] }): string[] {
	const origin = new URL(input.home).origin;
	const seen = new Set([pageKey(input.home)]);
	const chosen: string[] = [];
	const usable = (value: string) => {
		try {
			const url = new URL(value);
			return url.origin === origin && !NOT_A_PAGE.test(url.pathname);
		} catch {
			return false;
		}
	};
	const byDepth = [...input.sitemap].filter(usable).sort((a, b) => depth(a) - depth(b));
	for (const value of [...input.cited, ...byDepth, ...input.links].filter(usable)) {
		if (chosen.length >= MAX_PAGES - 1) break;
		const key = pageKey(value);
		if (key === null || seen.has(key)) continue;
		seen.add(key);
		chosen.push(value.split("#", 1)[0]);
	}
	return chosen;
}

interface PageVisit {
	page: CheckedPage;
	links: string[];
}

function stateOf(fetched: Fetched): PageState {
	if (fetched.kind === "offsite") return "offsite";
	if (fetched.kind === "failed") return "unreachable";
	if ([401, 403, 429].includes(fetched.status)) return "refused";
	return opened(fetched) ? "ok" : "error";
}

function toVisit(url: string, fetched: Fetched, about: { home: boolean; cited: boolean }): PageVisit {
	const response = fetched.kind === "response" ? fetched : null;
	const isHtml = /html/i.test(String(response?.headers["content-type"] ?? "text/html"));
	const read = response && opened(fetched) && isHtml ? readPage(response.body, response.url, response.headers) : null;
	return {
		page: {
			url,
			...about,
			state: stateOf(fetched),
			status: response?.status ?? null,
			ms: response?.ms ?? null,
			reading: read?.reading ?? null,
		},
		links: read?.links ?? [],
	};
}

async function visitPages(reach: Reach, urls: string[], isCited: (url: string) => boolean): Promise<PageVisit[]> {
	const visits: PageVisit[] = [];
	const queue = [...urls];
	const worker = async () => {
		for (let url = queue.shift(); url !== undefined && !reach.deadline.aborted; url = queue.shift()) {
			const fetched = await get(reach, url, { ms: PAGE_MS, maxBytes: MAX_PAGE_BYTES });
			// Our clock ran out, which says nothing about the page.
			if (reach.deadline.aborted && fetched.kind === "failed") return;
			visits.push(toVisit(url, fetched, { home: false, cited: isCited(url) }));
		}
	};
	await Promise.all(Array.from({ length: PAGES_AT_ONCE }, worker));
	const order = new Map(urls.map((url, index) => [url, index]));
	return visits.sort((a, b) => (order.get(a.page.url) ?? 0) - (order.get(b.page.url) ?? 0));
}

function crawlerAccess(robots: Robots, state: AuditResult["robots"], pages: CheckedPage[]): CrawlerAccess[] {
	return CRAWLERS.map(({ token }) => {
		const blocked = pages
			.filter(({ url }) => {
				const { pathname, search } = new URL(url);
				return state === "unreachable" || !isAllowed(robots, token, pathname + search);
			})
			.map((page) => page.url);
		const access = blocked.length === 0 ? "allowed" : blocked.length === pages.length ? "blocked" : "partly";
		return { token, access, blocked };
	});
}

function brokenLinks(visits: PageVisit[]): Evidence["links"] {
	const dead = new Map(
		visits.filter(({ page }) => page.state === "error").map(({ page }) => [pageKey(page.url), page.url]),
	);
	const found = new Map<string, { from: string; to: string }>();
	for (const { page, links } of visits) {
		for (const link of links) {
			const to = dead.get(pageKey(link));
			if (to && to !== page.url) found.set(`${page.url} ${to}`, { from: page.url, to });
		}
	}
	return [...found.values()].slice(0, 30);
}

export interface AuditInput {
	website: string;
	additionalDomains: string[];
	/** The brand's pages that AI answers cite, most cited first. */
	citedUrls: string[];
	fetch?: FetchPage;
}

export async function auditSite(input: AuditInput): Promise<AuditResult & { score: number }> {
	const start = new URL(/^https?:\/\//i.test(input.website) ? input.website : `https://${input.website}`);
	const isOwn = ownSite([start.hostname, ...input.additionalDomains]);
	const reach: Reach = { fetch: input.fetch ?? fetchExternal, isOwn, deadline: AbortSignal.timeout(TOTAL_MS) };

	const homeFetched = await get(reach, start.href, { ms: PAGE_MS, maxBytes: MAX_PAGE_BYTES });
	if (homeFetched.kind !== "response") {
		throw new SiteUnreachableError(start.href, homeFetched.kind === "offsite" ? homeFetched.to : null);
	}
	const homeUrl = homeFetched.url;
	const { origin } = new URL(homeUrl);

	const [{ state, robots }, llms] = await Promise.all([
		readRobots(reach, origin),
		get(reach, `${origin}/llms.txt`, { ms: FILE_MS, maxBytes: 2_000 }),
	]);
	const { sitemap, urls } = await findSitemap(reach, origin, robots.sitemaps);

	const citedKeys = new Set(input.citedUrls.map(pageKey));
	const isCited = (url: string) => citedKeys.has(pageKey(url));
	const home = toVisit(homeUrl, homeFetched, { home: true, cited: isCited(homeUrl) });
	const chosen = choosePages({ home: homeUrl, cited: input.citedUrls, sitemap: urls, links: home.links });
	const visits = [home, ...(await visitPages(reach, chosen, isCited))];
	const pages = visits.map((visit) => visit.page);

	const evidence = {
		origin,
		robots: state,
		sitemap,
		llmsTxt: opened(llms) && !/^\s*<(!doctype|html)/i.test(llms.body),
		crawlers: crawlerAccess(robots, state, pages),
		pages,
		incomplete: pages.length < chosen.length + 1,
	};
	return { version: 1, ...evidence, ...scoreAudit({ ...evidence, links: brokenLinks(visits), isOwn }) };
}
