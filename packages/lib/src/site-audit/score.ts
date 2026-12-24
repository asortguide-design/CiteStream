import {
	AREAS,
	type AreaKey,
	type AuditChanges,
	type AuditFinding,
	type AuditResult,
	type CheckedPage,
	CRAWLERS,
	type CrawlerAccess,
	type CrawlerPurpose,
	type FindingKey,
	MIN_WORDS,
	type PageReading,
	SLOW_MS,
} from "./types";

export const AREA_MAX: Record<AreaKey, number> = { access: 40, open: 25, readable: 15, signals: 15, discovery: 5 };
const SEARCH_CRAWLER_POINTS = 7;
const REQUEST_CRAWLER_POINTS = 2.5;
/** The homepage is what most answers fall back on, so a fault there costs more than on one page among many. */
const HOME_WEIGHT = 3;

const tenth = (value: number) => Math.round(value * 10) / 10;

export type Evidence = Omit<AuditResult, "version" | "areas" | "findings"> & {
	links: { from: string; to: string }[];
	/** Whether a URL is on one of the brand's own domains. */
	isOwn: (url: string) => boolean;
};

const weightOf = (page: CheckedPage) => (page.home ? HOME_WEIGHT : 1);
const weightSum = (pages: CheckedPage[]) => pages.reduce((sum, page) => sum + weightOf(page), 0);

function finding(
	area: AreaKey,
	key: FindingKey,
	points: number,
	about: Partial<Pick<AuditFinding, "pages" | "crawlers" | "links">> = {},
): AuditFinding {
	return { area, key, points: tenth(points), pages: [], crawlers: [], links: [], ...about };
}

const urlsOf = (pages: CheckedPage[]) => pages.map((page) => page.url);

function blockedFinding(evidence: Evidence, purpose: CrawlerPurpose, key: FindingKey, each: number): AuditFinding[] {
	const tokens = new Set(CRAWLERS.filter((crawler) => crawler.purpose === purpose).map((crawler) => crawler.token));
	const blocked = evidence.crawlers.filter((crawler) => tokens.has(crawler.token) && crawler.blocked.length > 0);
	if (blocked.length === 0) return [];
	const share = ({ blocked: urls }: CrawlerAccess) => {
		const shut = new Set(urls);
		return weightSum(evidence.pages.filter((page) => shut.has(page.url))) / weightSum(evidence.pages);
	};
	return [
		finding("access", key, each * blocked.reduce((sum, crawler) => sum + share(crawler), 0), {
			crawlers: blocked.map((crawler) => crawler.token),
			pages: [...new Set(blocked.flatMap((crawler) => crawler.blocked))],
		}),
	];
}

function accessFindings(evidence: Evidence): AuditFinding[] {
	if (evidence.robots === "unreachable") return [finding("access", "robots_unreachable", AREA_MAX.access)];
	return [
		...blockedFinding(evidence, "search", "search_blocked", SEARCH_CRAWLER_POINTS),
		...blockedFinding(evidence, "request", "request_blocked", REQUEST_CRAWLER_POINTS),
		...blockedFinding(evidence, "training", "training_blocked", 0),
	];
}

const OPEN_FAULTS: { key: FindingKey; applies: (page: CheckedPage) => boolean }[] = [
	{ key: "page_errors", applies: (page) => page.state === "error" || page.state === "unreachable" },
	{ key: "pages_refused", applies: (page) => page.state === "refused" },
	{ key: "redirects_away", applies: (page) => page.state === "offsite" },
	{ key: "noindex", applies: (page) => Boolean(page.reading?.noindex) },
];

function openFindings({ pages }: Evidence): AuditFinding[] {
	const total = weightSum(pages);
	return OPEN_FAULTS.flatMap(({ key, applies }) => {
		const hit = pages.filter(applies);
		if (hit.length === 0) return [];
		return [finding("open", key, (AREA_MAX.open * weightSum(hit)) / total, { pages: urlsOf(hit) })];
	});
}

type ReadPage = CheckedPage & { reading: PageReading };

function readingRules(isOwn: Evidence["isOwn"]) {
	const rules: { area: AreaKey; key: FindingKey; max: number; applies: (reading: PageReading) => boolean }[] = [
		{ area: "readable", key: "needs_javascript", max: 15, applies: (r) => r.words < MIN_WORDS },
		{ area: "signals", key: "title_missing", max: 4, applies: (r) => !r.title },
		{ area: "signals", key: "description_missing", max: 3, applies: (r) => !r.description },
		{ area: "signals", key: "structured_data_broken", max: 3, applies: (r) => r.structuredData.broken > 0 },
		{
			area: "signals",
			key: "structured_data_missing",
			max: 1.5,
			applies: (r) => r.structuredData.valid + r.structuredData.broken === 0,
		},
		{ area: "signals", key: "h1_count", max: 2, applies: (r) => r.h1Count !== 1 },
		{
			area: "signals",
			key: "canonical_elsewhere",
			max: 2,
			applies: (r) => r.canonical !== null && !isOwn(r.canonical),
		},
		{ area: "signals", key: "lang_missing", max: 1, applies: (r) => !r.lang },
		{ area: "signals", key: "canonical_missing", max: 0, applies: (r) => r.canonical === null },
	];
	return rules;
}

function readingFindings({ pages, isOwn }: Evidence): AuditFinding[] {
	const read = pages.filter((page): page is ReadPage => page.reading !== null);
	const total = weightSum(read);
	return readingRules(isOwn).flatMap(({ area, key, max, applies }) => {
		const hit = read.filter((page) => applies(page.reading));
		return hit.length === 0 ? [] : [finding(area, key, (max * weightSum(hit)) / total, { pages: urlsOf(hit) })];
	});
}

function discoveryFindings(evidence: Evidence): AuditFinding[] {
	const found: AuditFinding[] = [];
	if (evidence.sitemap.state === "missing") found.push(finding("discovery", "sitemap_missing", 2));
	if (evidence.sitemap.state === "broken") found.push(finding("discovery", "sitemap_broken", 2));
	if (evidence.links.length > 0) {
		const targets = new Set(evidence.links.map((link) => link.to)).size;
		found.push(
			finding("discovery", "broken_links", (2 * Math.min(targets, 3)) / 3, {
				links: evidence.links,
				pages: [...new Set(evidence.links.map((link) => link.from))],
			}),
		);
	}
	const opened = evidence.pages.filter((page) => page.ms !== null);
	const slow = opened.filter((page) => (page.ms ?? 0) > SLOW_MS);
	if (slow.length > 0) {
		found.push(finding("discovery", "slow_pages", weightSum(slow) / weightSum(opened), { pages: urlsOf(slow) }));
	}
	return found;
}

/** With no page read there is nothing to judge the text by, so those points go with whatever kept the pages shut. */
function unreadable(evidence: Evidence): AreaKey[] {
	return evidence.pages.some((page) => page.reading !== null) ? [] : ["readable", "signals"];
}

export function scoreAudit(evidence: Evidence): Pick<AuditResult, "areas" | "findings"> & { score: number } {
	const findings = [
		...accessFindings(evidence),
		...openFindings(evidence),
		...readingFindings(evidence),
		...discoveryFindings(evidence),
	].sort((a, b) => b.points - a.points || b.pages.length - a.pages.length);
	const lost = unreadable(evidence);
	const areas = AREAS.map((key) => {
		const off = findings.filter((item) => item.area === key).reduce((sum, item) => sum + item.points, 0);
		return { key, max: AREA_MAX[key], points: lost.includes(key) ? 0 : tenth(Math.max(0, AREA_MAX[key] - off)) };
	});
	return { findings, areas, score: Math.round(areas.reduce((sum, area) => sum + area.points, 0)) };
}

/** Only findings that cost points count as something to fix. */
export function compareAudits(before: AuditResult, now: AuditResult): AuditChanges {
	const costly = (result: AuditResult) => result.findings.filter((item) => item.points > 0);
	const earlier = new Map(costly(before).map((item) => [item.key, item]));
	const current = new Map(costly(now).map((item) => [item.key, item]));
	return {
		fixed: [...earlier.values()].filter((item) => !current.has(item.key)),
		appeared: [...current.keys()].filter((key) => !earlier.has(key)),
		improved: [...current.values()].flatMap((item) => {
			const old = earlier.get(item.key);
			if (!old || item.pages.length === 0 || old.pages.length <= item.pages.length) return [];
			return [{ key: item.key, before: old.pages.length, now: item.pages.length }];
		}),
	};
}
