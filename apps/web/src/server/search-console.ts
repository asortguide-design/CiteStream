/** Google Search Console over plain HTTP: how Google ranked a site its owner has given us access to. */
import type { KeywordData, KeywordMonth, RankedKeyword } from "@workspace/lib/search-data/types";
import { z } from "zod";
import type { AiVisitsWindow, VisitRow } from "@/lib/ai-overviews";
import { keywordData } from "@/lib/search-csv";
import { accessToken, GOOGLE_TOKEN_URL, GoogleApiError, googleRequest, type ServiceAccount } from "@/server/google-api";

const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
/** The most rows one request can return. */
const ROW_LIMIT = 25_000;
/** Search Console finishes counting a day two to three days later. */
const SETTLING_DAYS = 3;
const PERIOD_DAYS = 28;
const PAST_MONTHS = 12;

export interface ConsoleEndpoints {
	tokenUrl: string;
	dataUrl: string;
}

const GOOGLE: ConsoleEndpoints = { tokenUrl: GOOGLE_TOKEN_URL, dataUrl: "https://www.googleapis.com" };

const sitesSchema = z.object({
	siteEntry: z.array(z.object({ siteUrl: z.string(), permissionLevel: z.string().optional() })).default([]),
});

const hostOf = (url: string) => {
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return null;
	}
};

/** A domain property covers every address of the site, so it wins over one for a single address. */
function bestProperty(urls: string[], domain: string): string | null {
	if (urls.includes(`sc-domain:${domain}`)) return `sc-domain:${domain}`;
	const byAddress = urls
		.filter((url) => hostOf(url) === domain)
		.sort((a, b) => Number(b.startsWith("https:")) - Number(a.startsWith("https:")) || a.length - b.length);
	return byAddress[0] ?? null;
}

/** The property for this site that the account can read; throws `no_access` when there is none. */
export async function findProperty(
	account: ServiceAccount,
	domain: string,
	endpoints: ConsoleEndpoints = GOOGLE,
): Promise<string> {
	const token = await accessToken(account, SCOPE, endpoints.tokenUrl);
	const parsed = sitesSchema.safeParse(await googleRequest(`${endpoints.dataUrl}/webmasters/v3/sites`, token));
	if (!parsed.success) throw new GoogleApiError("unknown");
	const readable = parsed.data.siteEntry.filter((site) => site.permissionLevel !== "siteUnverifiedUser");
	const property = bestProperty(
		readable.map((site) => site.siteUrl),
		domain,
	);
	if (!property) throw new GoogleApiError("no_access");
	return property;
}

const VERIFY_SCOPE = "https://www.googleapis.com/auth/siteverification";
/** Adding a site to the account's list needs more than reading. Nothing else here asks for it. */
const ADD_SITE_SCOPE = "https://www.googleapis.com/auth/webmasters";

/** Where the owner puts Google's proof: a record on the domain, or a tag on the homepage. */
export type ProofMethod = "DNS_TXT" | "META";

export interface SiteProofs {
	domain: string;
	/** The one address a homepage tag covers; a domain record covers all of them. */
	homepage: string;
	record: string;
	tag: string;
}

const proofTarget = (method: ProofMethod, site: Pick<SiteProofs, "domain" | "homepage">) =>
	method === "DNS_TXT" ? { type: "INET_DOMAIN", identifier: site.domain } : { type: "SITE", identifier: site.homepage };

const proofSchema = z.object({ token: z.string().min(1).max(1000) });

/**
 * What the owner has to publish for Google to accept the account as an owner of the site. Google gives the
 * same account the same proof each time, so it can be asked for again rather than stored.
 */
export async function siteProofs(
	account: ServiceAccount,
	site: Pick<SiteProofs, "domain" | "homepage">,
	endpoints: ConsoleEndpoints = GOOGLE,
): Promise<SiteProofs> {
	const token = await accessToken(account, VERIFY_SCOPE, endpoints.tokenUrl);
	const proof = async (verificationMethod: ProofMethod) => {
		const body = { verificationMethod, site: proofTarget(verificationMethod, site) };
		const parsed = proofSchema.safeParse(
			await googleRequest(`${endpoints.dataUrl}/siteVerification/v1/token`, token, body),
		);
		if (!parsed.success) throw new GoogleApiError("unknown");
		return parsed.data.token;
	};
	const [record, tag] = await Promise.all([proof("DNS_TXT"), proof("META")]);
	return {
		...site,
		record,
		tag: tag.startsWith("<") ? tag : `<meta name="google-site-verification" content="${tag}" />`,
	};
}

/** Has Google look for the published proof; throws `bad_property` when it isn't there yet. */
export async function claimSite(
	account: ServiceAccount,
	method: ProofMethod,
	site: Pick<SiteProofs, "domain" | "homepage">,
	endpoints: ConsoleEndpoints = GOOGLE,
): Promise<void> {
	const verifyToken = await accessToken(account, VERIFY_SCOPE, endpoints.tokenUrl);
	await googleRequest(
		`${endpoints.dataUrl}/siteVerification/v1/webResource?verificationMethod=${method}`,
		verifyToken,
		{ site: proofTarget(method, site) },
	);
	// Owning a site doesn't list it in Search Console; the account has to add it as well.
	const property = method === "DNS_TXT" ? `sc-domain:${site.domain}` : site.homepage;
	const addToken = await accessToken(account, ADD_SITE_SCOPE, endpoints.tokenUrl);
	await googleRequest(
		`${endpoints.dataUrl}/webmasters/v3/sites/${encodeURIComponent(property)}`,
		addToken,
		undefined,
		"PUT",
	);
}

const reportSchema = z.object({
	rows: z
		.array(
			z.object({
				keys: z.array(z.string()).min(1),
				clicks: z.number().nonnegative(),
				impressions: z.number().nonnegative(),
				position: z.number().positive(),
			}),
		)
		.default([]),
});
type Row = z.infer<typeof reportSchema>["rows"][number];

interface Period {
	startDate: string;
	endDate: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const isoDay = (at: number) => new Date(at).toISOString().slice(0, 10);

function currentPeriod(now: Date): Period {
	const end = now.getTime() - SETTLING_DAYS * DAY_MS;
	return { startDate: isoDay(end - (PERIOD_DAYS - 1) * DAY_MS), endDate: isoDay(end) };
}

/** The last twelve calendar months that Search Console has finished counting. */
function pastMonths(now: Date, countedTo: string): Period[] {
	return Array.from({ length: PAST_MONTHS }, (_, index) => {
		const month = now.getUTCMonth() - PAST_MONTHS + index;
		return {
			startDate: isoDay(Date.UTC(now.getUTCFullYear(), month, 1)),
			endDate: isoDay(Date.UTC(now.getUTCFullYear(), month + 1, 0)),
		};
	}).filter((period) => period.endDate <= countedTo);
}

const toKeyword = (row: Row, url: string | null): RankedKeyword => ({
	keyword: row.keys[0].slice(0, 400),
	position: row.position,
	volume: null,
	difficulty: null,
	intent: null,
	cpc: null,
	url: url?.slice(0, 2000) ?? null,
	visits: null,
	clicks: Math.round(row.clicks),
	impressions: Math.round(row.impressions),
});

function toMonth(period: Period, rows: Row[]): KeywordMonth {
	const { total, topTen } = keywordData(rows.map((row) => toKeyword(row, null)));
	return {
		month: period.startDate.slice(0, 7),
		total,
		topTen,
		visits: rows.reduce((sum, row) => sum + row.clicks, 0),
	};
}

/** The page that earned each keyword the most clicks, then the most views. */
function topPages(rows: Row[]): Map<string, string> {
	const best = new Map<string, Row>();
	for (const row of rows) {
		const current = best.get(row.keys[0]);
		const isBetter =
			!current ||
			row.clicks > current.clicks ||
			(row.clicks === current.clicks && row.impressions > current.impressions);
		if (isBetter) best.set(row.keys[0], row);
	}
	return new Map([...best].map(([keyword, row]) => [keyword, row.keys[1]]));
}

export async function fetchConsoleKeywords(
	account: ServiceAccount,
	propertyUrl: string,
	now: Date,
	endpoints: ConsoleEndpoints = GOOGLE,
): Promise<KeywordData> {
	const token = await accessToken(account, SCOPE, endpoints.tokenUrl);
	const url = `${endpoints.dataUrl}/webmasters/v3/sites/${encodeURIComponent(propertyUrl)}/searchAnalytics/query`;
	const report = async (period: Period, dimensions: string[]) => {
		const body = { ...period, dimensions, type: "web", rowLimit: ROW_LIMIT };
		const parsed = reportSchema.safeParse(await googleRequest(url, token, body));
		if (!parsed.success) throw new GoogleApiError("unknown");
		return parsed.data.rows;
	};

	const period = currentPeriod(now);
	const [queries, pages, history] = await Promise.all([
		report(period, ["query"]),
		report(period, ["query", "page"]),
		Promise.all(pastMonths(now, period.endDate).map(async (past) => toMonth(past, await report(past, ["query"])))),
	]);
	const pageOf = topPages(pages);
	return {
		...keywordData(queries.map((row) => toKeyword(row, pageOf.get(row.keys[0]) ?? null))),
		history: history.filter((month) => month.total > 0),
	};
}

const visitsSchema = z.object({
	rows: z
		.array(
			z.object({
				keys: z.array(z.string()).min(1),
				clicks: z.number().nonnegative(),
				impressions: z.number().nonnegative(),
			}),
		)
		.default([]),
});

/**
 * How Google's AI answers (AI Overviews and AI Mode, which it counts together) showed the site.
 * `scope: "generativeAi"` is what limits a report to them. Google gives no search terms and no position for these.
 */
export async function fetchAiVisits(
	account: ServiceAccount,
	propertyUrl: string,
	window: AiVisitsWindow,
	endpoints: ConsoleEndpoints = GOOGLE,
) {
	const token = await accessToken(account, SCOPE, endpoints.tokenUrl);
	const url = `${endpoints.dataUrl}/webmasters/v3/sites/${encodeURIComponent(propertyUrl)}/searchAnalytics/query`;
	const report = async (
		startDate: string,
		dimension: string,
		scope: "generativeAi" | "overall",
	): Promise<VisitRow[]> => {
		const body = {
			startDate,
			endDate: window.to,
			dimensions: [dimension],
			type: "web",
			scope,
			rowLimit: ROW_LIMIT,
		};
		const parsed = visitsSchema.safeParse(await googleRequest(url, token, body));
		if (!parsed.success) throw new GoogleApiError("unknown");
		return parsed.data.rows.map(({ keys, clicks, impressions }) => ({ key: keys[0], clicks, impressions }));
	};

	const dailyFrom = window.previousFrom ?? window.from;
	const [ai, all, pages, countries, devices] = await Promise.all([
		report(dailyFrom, "date", "generativeAi"),
		report(dailyFrom, "date", "overall"),
		report(window.from, "page", "generativeAi"),
		report(window.from, "country", "generativeAi"),
		report(window.from, "device", "generativeAi"),
	]);
	return { ai, all, pages, countries, devices };
}
