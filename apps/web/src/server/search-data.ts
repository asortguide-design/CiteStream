import { cleanAndValidateDomain, extractDomain, normalizeUrl } from "@workspace/lib/citations/domain-categories";
import { db } from "@workspace/lib/db/db";
import { brands, competitors, type SearchSnapshot, searchSnapshots } from "@workspace/lib/db/schema";
import { canCheckSearch, fetchBacklinks, fetchKeywords, SearchDataError } from "@workspace/lib/search-data";
import {
	type AnchorText,
	BACKLINKS_MONTHLY_MINIMUM_USD,
	type Backlink,
	type KeywordData,
	type KeywordMonth,
	type LinkMonth,
	type ReferringDomain,
	type SearchData,
	type SearchKind,
	type SearchProblem,
	searchDataSchema,
} from "@workspace/lib/search-data/types";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getCitationUrlStats } from "@/lib/rollup-read";
import {
	type CitedDomain,
	citedWithoutLink,
	compareKeywords,
	extendHistory,
	type KeywordMovement,
	type KeywordRow,
	listsAllDomains,
	type SearchProvider,
	type SearchView,
	sameSite,
} from "@/lib/search-data";
import { resolveLookbackRange } from "@/lib/timezone-utils";
import { m } from "@/paraglide/messages";
import { GoogleApiError } from "@/server/google-api";
import { fetchConsoleKeywords, findProperty } from "@/server/search-console";
import { consoleProblemMessage, getSearchSettings, openConsole, providersOn } from "@/server/search-settings";

const CHECKS_LISTED = 12;
const GAPS_LISTED = 15;
/** Rankings and links move slowly, and some checks are paid for, so once a day is plenty. */
const MIN_GAP_MS = 24 * 60 * 60 * 1000;

export type SearchSource = "search_console" | "import" | "dataforseo";

const SOURCES: Record<SearchProvider, SearchSource[]> = {
	search_console: ["search_console", "import"],
	dataforseo: ["dataforseo"],
};

export interface SearchSite {
	domain: string;
	name: string;
	isBrand: boolean;
}

interface SearchPage {
	sites: SearchSite[];
	site: SearchSite;
	/** The sources turned on for this brand. */
	providers: SearchProvider[];
	/** The one these figures come from; null when none is on. */
	provider: SearchProvider | null;
	/** Whether that source can answer for this site at the press of a button. */
	canCheck: boolean;
	market: { country: string; language: string };
	source: SearchSource | null;
	checkedAt: string | null;
	checks: { id: string; checkedAt: string; source: SearchSource; total: number }[];
}

export interface KeywordsPage extends SearchPage {
	data: {
		total: number;
		listed: number;
		topThree: number;
		topTen: number;
		visits: number | null;
		clicks: number | null;
		movement: KeywordMovement | null;
		history: KeywordMonth[];
		rows: KeywordRow[];
		/** Whether the brand's own rankings are known, to set a competitor's against. */
		hasOwn: boolean;
	} | null;
}

export interface BacklinksPage extends SearchPage {
	data: {
		total: number | null;
		domains: number;
		strength: number | null;
		/** Sites that weren't linking at the check before; null when that can't be told. */
		newDomains: number | null;
		links: Backlink[];
		referringDomains: (ReferringDomain & { citations: number; isNew: boolean })[];
		citedDomains: number;
		anchors: AnchorText[];
		months: LinkMonth[];
		/** Null when the list of linking sites is partial, so a missing one may still link. */
		gaps: CitedDomain[] | null;
	} | null;
}

async function sitesOf(brandId: string) {
	const [[brand], rivals] = await Promise.all([
		db.select().from(brands).where(eq(brands.id, brandId)),
		db
			.select({ name: competitors.name, domains: competitors.domains })
			.from(competitors)
			.where(eq(competitors.brandId, brandId))
			.orderBy(competitors.name),
	]);
	if (!brand) throw new Error(m.brand_not_found());
	const own: SearchSite = { domain: extractDomain(brand.website), name: brand.name, isBrand: true };
	const theirs = rivals.flatMap(({ name, domains }) => {
		const domain = domains[0] && cleanAndValidateDomain(domains[0]);
		return domain ? [{ domain, name, isBrand: false }] : [];
	});
	return {
		brand,
		own,
		sites: [own, ...theirs],
		tracked: [
			own.domain,
			...brand.additionalDomains.map(extractDomain),
			...rivals.flatMap((r) => r.domains.map(extractDomain)),
		],
	};
}

type Sites = Awaited<ReturnType<typeof sitesOf>>;

/** Only the brand's and its tracked competitors' sites, so a request can't spend money on any other. */
function pickSite({ sites, own }: Sites, domain: string | undefined): SearchSite {
	if (!domain) return own;
	const site = sites.find((candidate) => candidate.domain === domain);
	if (!site) throw new Error(m.site_not_tracked());
	return site;
}

type Checked = Omit<SearchSnapshot, "result" | "source"> & { source: SearchSource; result: SearchData };

async function snapshots(
	brandId: string,
	kind: SearchKind,
	domain: string,
	sources: SearchSource[],
	limit: number,
): Promise<Checked[]> {
	const rows = await db
		.select()
		.from(searchSnapshots)
		.where(
			and(
				eq(searchSnapshots.brandId, brandId),
				eq(searchSnapshots.kind, kind),
				eq(searchSnapshots.domain, domain),
				inArray(searchSnapshots.source, sources),
			),
		)
		.orderBy(desc(searchSnapshots.createdAt))
		.limit(limit);
	return rows.flatMap(({ result, source, ...row }) => {
		const parsed = searchDataSchema.safeParse(result);
		return parsed.success ? [{ ...row, source: source as SearchSource, result: parsed.data }] : [];
	});
}

/** A paid check and a file, or two countries, count different things, so only like is set against like. */
const isComparable = (a: Checked, b: Checked) => a.source === b.source && a.country === b.country;

/** The one asked for, else the first that has something to show. The two are never mixed. */
async function pickProvider(
	on: SearchProvider[],
	asked: SearchProvider | undefined,
	checksOf: (provider: SearchProvider) => Promise<Checked[]>,
): Promise<{ provider: SearchProvider | null; checks: Checked[] }> {
	const candidates = asked && on.includes(asked) ? [asked] : on;
	const found = await Promise.all(candidates.map(async (provider) => ({ provider, checks: await checksOf(provider) })));
	return found.find(({ checks }) => checks.length > 0) ?? found.at(0) ?? { provider: null, checks: [] };
}

function canCheck(provider: SearchProvider | null, kind: SearchKind, site: SearchSite, connected: boolean): boolean {
	if (provider === "dataforseo") return canCheckSearch();
	// Google shows a site's owner their own rankings, and offers no way to fetch links.
	return provider === "search_console" && connected && kind === "keywords" && site.isBrand;
}

async function pageOf(brandId: string, kind: SearchKind, view: SearchView) {
	const [all, settings] = await Promise.all([sitesOf(brandId), getSearchSettings(brandId)]);
	const site = pickSite(all, view.site);
	const providers = providersOn(settings);
	const { provider, checks } = await pickProvider(providers, view.from, (candidate) =>
		snapshots(brandId, kind, site.domain, SOURCES[candidate], CHECKS_LISTED),
	);
	const latest = checks.at(0);
	const before = latest && checks.slice(1).find((check) => isComparable(check, latest));
	const page: SearchPage = {
		sites: all.sites,
		site,
		providers,
		provider,
		canCheck: canCheck(provider, kind, site, settings.propertyUrl !== null),
		market: { country: all.brand.country, language: all.brand.language },
		source: latest?.source ?? null,
		checkedAt: latest?.createdAt.toISOString() ?? null,
		checks: checks.map((check) => ({
			id: check.id,
			checkedAt: check.createdAt.toISOString(),
			source: check.source,
			total: check.result.kind === "keywords" ? check.result.total : check.result.domains,
		})),
	};
	return { page, tracked: all.tracked, own: all.own, latest, before };
}

function recentCitations(brandId: string) {
	const { fromDateStr, toDateStr } = resolveLookbackRange("3m", "UTC");
	return getCitationUrlStats({ brandId, from: fromDateStr, to: toDateStr, timezone: "UTC" });
}

export async function getKeywordsPage(brandId: string, view: SearchView = {}): Promise<KeywordsPage> {
	const { page, own, latest, before } = await pageOf(brandId, "keywords", view);
	const now = latest?.result;
	if (now?.kind !== "keywords" || !page.provider) return { ...page, data: null };

	const [stats, [ownCheck]] = await Promise.all([
		recentCitations(brandId),
		page.site.isBrand ? [] : snapshots(brandId, "keywords", own.domain, SOURCES[page.provider], 1),
	]);
	const cited = new Map<string, number>();
	for (const { url, count } of stats) cited.set(normalizeUrl(url), (cited.get(normalizeUrl(url)) ?? 0) + count);
	const ownResult = ownCheck?.result.kind === "keywords" ? ownCheck.result : null;
	const ownPositions = new Map(ownResult?.keywords.map((row) => [row.keyword.toLowerCase(), row.position]));
	const { rows, movement } = compareKeywords(now, before?.result.kind === "keywords" ? before.result : null);
	const measured = now.keywords.some((row) => row.clicks !== null);
	return {
		...page,
		data: {
			total: now.total,
			listed: now.keywords.length,
			topThree: now.topThree,
			topTen: now.topTen,
			visits: now.visits,
			clicks: measured ? now.keywords.reduce((sum, row) => sum + (row.clicks ?? 0), 0) : null,
			movement,
			history: now.history,
			hasOwn: ownResult !== null,
			rows: rows.map((row) => ({
				...row,
				cited: row.url === null ? null : (cited.get(normalizeUrl(row.url)) ?? 0),
				ownPosition: ownPositions.get(row.keyword.toLowerCase()) ?? null,
			})),
		},
	};
}

function citedDomains(stats: { domain: string; count: number }[]): CitedDomain[] {
	const totals = new Map<string, number>();
	for (const { domain, count } of stats) {
		const key = extractDomain(domain);
		totals.set(key, (totals.get(key) ?? 0) + count);
	}
	return [...totals].map(([domain, citations]) => ({ domain, citations }));
}

export async function getBacklinksPage(brandId: string, view: SearchView = {}): Promise<BacklinksPage> {
	const { page, tracked, latest, before } = await pageOf(brandId, "backlinks", view);
	const now = latest?.result;
	if (now?.kind !== "backlinks") return { ...page, data: null };

	const cited = citedDomains(await recentCitations(brandId));
	const citations = new Map(cited.map((site) => [site.domain, site.citations]));
	const past = before?.result.kind === "backlinks" && listsAllDomains(before.result) ? before.result : null;
	const knew = new Set(past?.referringDomains.map((site) => site.domain));
	const referringDomains = now.referringDomains.map((site) => ({
		...site,
		citations: citations.get(site.domain) ?? 0,
		isNew: past !== null && !knew.has(site.domain),
	}));
	return {
		...page,
		data: {
			total: now.total,
			domains: now.domains,
			strength: now.strength,
			newDomains: past && referringDomains.filter((site) => site.isNew).length,
			links: now.links,
			referringDomains,
			citedDomains: referringDomains.filter((site) => site.citations > 0).length,
			anchors: now.anchors,
			months: now.months,
			gaps:
				page.site.isBrand && listsAllDomains(now)
					? citedWithoutLink(
							cited.filter((site) => !sameSite(site.domain, "google.com")),
							now.referringDomains,
							tracked,
							GAPS_LISTED,
						)
					: null,
		},
	};
}

const PROBLEMS: Record<SearchProblem, () => string> = {
	no_credentials: m.search_no_credentials,
	wrong_credentials: m.search_wrong_credentials,
	no_subscription: () => m.search_no_subscription({ price: `$${BACKLINKS_MONTHLY_MINIMUM_USD}` }),
	no_balance: m.search_no_balance,
	unreachable: m.search_unreachable,
	unknown: m.search_unknown_problem,
};

function pastHistory(before: Checked | undefined): KeywordMonth[] {
	return before?.result.kind === "keywords" ? before.result.history : [];
}

const withHistory = (data: KeywordData, before: Checked | undefined, now: Date): KeywordData => ({
	...data,
	history: extendHistory(pastHistory(before), data, now.toISOString().slice(0, 7)),
});

async function checkConsole(brandId: string, kind: SearchKind, site: SearchSite): Promise<SearchSite> {
	if (kind !== "keywords" || !site.isBrand) throw new Error(m.console_own_keywords_only());
	const account = await openConsole(brandId);
	const past = await snapshots(brandId, kind, site.domain, ["search_console"], CHECKS_LISTED);
	const now = new Date();
	refuseIfRecent(past.at(0), now);
	const result = withHistory(
		// Looked up again, since the brand's address or the account's access may have changed.
		await fetchConsoleKeywords(account, await findProperty(account, site.domain), now),
		past.at(0),
		now,
	);
	await db
		.insert(searchSnapshots)
		.values({ brandId, kind, domain: site.domain, source: "search_console", country: null, result });
	return site;
}

async function checkDataForSeo(brandId: string, kind: SearchKind, site: SearchSite, brand: Sites["brand"]) {
	if (!canCheckSearch()) throw new Error(PROBLEMS.no_credentials());
	const now = new Date();
	const { country, language } = brand;
	// Links aren't counted per country.
	const checkedCountry = kind === "keywords" ? country : null;
	const paid = await snapshots(brandId, kind, site.domain, ["dataforseo"], CHECKS_LISTED);
	const latest = paid.find((check) => check.country === checkedCountry);
	refuseIfRecent(latest, now);
	const result =
		kind === "keywords"
			? withHistory(
					await fetchKeywords({ domain: site.domain, country, language, withHistory: !latest, now }),
					latest,
					now,
				)
			: await fetchBacklinks({ domain: site.domain, now });
	await db
		.insert(searchSnapshots)
		.values({ brandId, kind, domain: site.domain, source: "dataforseo", country: checkedCountry, result });
	return site;
}

function refuseIfRecent(latest: Checked | undefined, now: Date) {
	if (latest && now.getTime() - latest.createdAt.getTime() < MIN_GAP_MS) throw new Error(m.search_checked_today());
}

export async function checkSearch(
	brandId: string,
	kind: SearchKind,
	provider: SearchProvider,
	domain?: string,
): Promise<SearchSite> {
	const [all, settings] = await Promise.all([sitesOf(brandId), getSearchSettings(brandId)]);
	const site = pickSite(all, domain);
	if (!providersOn(settings).includes(provider)) throw new Error(m.source_is_off());
	try {
		return provider === "search_console"
			? await checkConsole(brandId, kind, site)
			: await checkDataForSeo(brandId, kind, site, all.brand);
	} catch (error) {
		if (error instanceof SearchDataError) {
			console.error("[search-data] check failed", { brandId, kind, message: error.message });
			throw new Error(PROBLEMS[error.problem]());
		}
		if (error instanceof GoogleApiError) {
			console.error("[search-data] check failed", { brandId, kind, message: error.message });
			throw new Error(consoleProblemMessage(error.problem, settings.accountEmail ?? "", site.domain));
		}
		throw error;
	}
}

export async function importSearch(brandId: string, data: SearchData, domain?: string): Promise<SearchSite> {
	const site = pickSite(await sitesOf(brandId), domain);
	const now = new Date();
	const [before] = await snapshots(brandId, data.kind, site.domain, ["import"], 1);
	const result = data.kind === "keywords" ? withHistory(data, before, now) : data;
	await db
		.insert(searchSnapshots)
		.values({ brandId, kind: data.kind, domain: site.domain, source: "import", country: null, result });
	return site;
}
