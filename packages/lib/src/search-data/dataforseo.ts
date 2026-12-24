import { googleGeotargetId } from "@workspace/config/markets";
import { z } from "zod";
import { dfsAuthFetch, isDataforseoConfigured } from "../providers/registry/dataforseo-shared";
import {
	type AnchorText,
	type Backlink,
	type BacklinkData,
	type KeywordData,
	type KeywordMonth,
	type LinkMonth,
	MAX_DOMAINS,
	type RankedKeyword,
	type ReferringDomain,
	type SearchProblem,
} from "./types";

const HOST = "https://api.dataforseo.com/v3";
const TIMEOUT_MS = 45_000;
const KEYWORD_LIMIT = 500;
const LINK_LIMIT = 300;
const LOST_LIMIT = 100;
const ANCHOR_LIMIT = 100;
const HISTORY_MONTHS = 12;

export class SearchDataError extends Error {
	constructor(
		readonly problem: SearchProblem,
		detail?: string,
	) {
		super(`DataForSEO: ${detail ?? problem}`);
		this.name = "SearchDataError";
	}
}

const envelopeSchema = z.object({
	status_code: z.number(),
	status_message: z.string().nullish(),
	tasks: z
		.array(
			z.object({
				status_code: z.number(),
				status_message: z.string().nullish(),
				result: z.array(z.unknown()).nullish(),
			}),
		)
		.nullish(),
});

const OK = 20_000;
const NO_RESULTS = 40_102;
const PROBLEMS: Record<number, SearchProblem> = {
	40100: "wrong_credentials",
	40104: "wrong_credentials",
	40200: "no_balance",
	40204: "no_subscription",
	40210: "no_balance",
};

function failure(code: number, message: string | null | undefined): SearchDataError {
	const problem = PROBLEMS[code] ?? (code >= 50_000 ? "unreachable" : "unknown");
	return new SearchDataError(problem, `${code} ${message ?? ""}`.trim());
}

/** The first result of one live request, or null when DataForSEO knows nothing about the site. */
async function ask<T extends z.ZodType>(path: string, body: object, schema: T): Promise<z.infer<T> | null> {
	let json: unknown;
	try {
		const response = await dfsAuthFetch(`${HOST}/${path}`, {
			method: "POST",
			body: JSON.stringify([body]),
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		json = await response.json();
	} catch (error) {
		throw new SearchDataError("unreachable", error instanceof Error ? error.message : undefined);
	}
	const envelope = envelopeSchema.safeParse(json);
	if (!envelope.success) throw new SearchDataError("unknown", "unreadable response");
	const { status_code, status_message, tasks } = envelope.data;
	const task = tasks?.[0];
	if (!task) throw failure(status_code, status_message);
	if (task.status_code === NO_RESULTS) return null;
	if (task.status_code !== OK) throw failure(task.status_code, task.status_message);
	const result = task.result?.[0];
	if (result === null || result === undefined) return null;
	const parsed = schema.safeParse(result);
	if (!parsed.success) throw new SearchDataError("unknown", `${path} answered in a shape we don't know`);
	return parsed.data;
}

const number = z.number().nullish();
const text = z.string().nullish();
const whole = (value: number | null | undefined) => Math.max(0, Math.round(value ?? 0));
const optionalWhole = (value: number | null | undefined) =>
	value === null || value === undefined ? null : whole(value);
const outOf100 = (value: number | null | undefined) =>
	value === null || value === undefined ? null : Math.min(100, whole(value));
const clip = (value: string | null | undefined, max: number) => value?.trim().slice(0, max) || null;

const metricsSchema = z.object({ pos_1: number, pos_2_3: number, pos_4_10: number, etv: number, count: number });
const organicSchema = z.object({ organic: metricsSchema.nullish() }).nullish();

const rankedSchema = z.object({
	total_count: number,
	metrics: organicSchema,
	items: z
		.array(
			z.object({
				keyword_data: z.object({
					keyword: z.string(),
					keyword_info: z.object({ search_volume: number, cpc: number }).nullish(),
					keyword_properties: z.object({ keyword_difficulty: number }).nullish(),
					search_intent_info: z.object({ main_intent: text }).nullish(),
				}),
				ranked_serp_element: z.object({
					serp_item: z.object({ rank_group: z.number().positive(), url: text, etv: number }),
				}),
			}),
		)
		.nullish(),
});

const historySchema = z.object({
	items: z.array(z.object({ year: z.number(), month: z.number(), metrics: organicSchema })).nullish(),
});

const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

function figures(metrics: z.infer<typeof organicSchema>) {
	const organic = metrics?.organic;
	const topThree = whole(organic?.pos_1) + whole(organic?.pos_2_3);
	return {
		total: whole(organic?.count),
		topThree,
		topTen: topThree + whole(organic?.pos_4_10),
		visits: whole(organic?.etv),
	};
}

export interface KeywordRequest {
	domain: string;
	country: string;
	language: string;
	/** Charged for separately, so it is asked for once and carried along after that. */
	withHistory: boolean;
	now: Date;
}

/** A keyword can rank with several pages; the reader wants the one Google puts highest. */
function bestPerKeyword(keywords: RankedKeyword[]): RankedKeyword[] {
	const best = new Map<string, RankedKeyword>();
	for (const keyword of keywords) {
		const current = best.get(keyword.keyword);
		if (!current || keyword.position < current.position) best.set(keyword.keyword, keyword);
	}
	return [...best.values()];
}

export async function fetchKeywords(request: KeywordRequest): Promise<KeywordData> {
	const market = {
		target: request.domain,
		location_code: googleGeotargetId(request.country),
		language_code: request.language,
	};
	const from = new Date(Date.UTC(request.now.getUTCFullYear(), request.now.getUTCMonth() - HISTORY_MONTHS, 1));
	const [ranked, past] = await Promise.all([
		ask(
			"dataforseo_labs/google/ranked_keywords/live",
			{
				...market,
				item_types: ["organic"],
				limit: KEYWORD_LIMIT,
				order_by: ["keyword_data.keyword_info.search_volume,desc"],
			},
			rankedSchema,
		),
		request.withHistory
			? ask(
					"dataforseo_labs/google/historical_rank_overview/live",
					{ ...market, date_from: from.toISOString().slice(0, 10) },
					historySchema,
				)
			: null,
	]);

	const keywords = (ranked?.items ?? []).map(({ keyword_data: data, ranked_serp_element: { serp_item: place } }) => ({
		keyword: data.keyword.slice(0, 400),
		position: place.rank_group,
		volume: optionalWhole(data.keyword_info?.search_volume),
		difficulty: outOf100(data.keyword_properties?.keyword_difficulty),
		intent: clip(data.search_intent_info?.main_intent, 40),
		cpc: data.keyword_info?.cpc ?? null,
		url: clip(place.url, 2000),
		visits: place.etv ?? null,
		clicks: null,
		impressions: null,
	}));
	const now = figures(ranked?.metrics);
	const history: KeywordMonth[] = (past?.items ?? []).map((item) => {
		const { total, topTen, visits } = figures(item.metrics);
		return { month: monthKey(item.year, item.month), total, topTen, visits };
	});
	return {
		version: 1,
		kind: "keywords",
		...now,
		total: now.total || whole(ranked?.total_count),
		keywords: bestPerKeyword(keywords),
		history: history.sort((a, b) => a.month.localeCompare(b.month)),
	};
}

/** `2026-11-02 04:10:00 +00:00`, of which the day is enough. */
const dayOf = (value: string | null | undefined) => /^\d{4}-\d{2}-\d{2}/.exec(value ?? "")?.[0] ?? null;

const summarySchema = z.object({ rank: number, backlinks: number, referring_domains: number });

const linksSchema = z.object({
	items: z
		.array(
			z.object({
				url_from: z.string(),
				domain_from: z.string(),
				page_from_title: text,
				url_to: text,
				anchor: text,
				dofollow: z.boolean().nullish(),
				page_from_rank: number,
				is_new: z.boolean().nullish(),
				first_seen: text,
				last_seen: text,
			}),
		)
		.nullish(),
});

const domainsSchema = z.object({
	items: z.array(z.object({ domain: text, rank: number, backlinks: number, first_seen: text })).nullish(),
});

const anchorsSchema = z.object({
	items: z.array(z.object({ anchor: text, backlinks: number, referring_domains: number })).nullish(),
});

const monthsSchema = z.object({
	items: z.array(z.object({ date: z.string(), new_backlinks: number, lost_backlinks: number })).nullish(),
});

function toLinks(result: z.infer<typeof linksSchema> | null, lost: boolean): Backlink[] {
	return (result?.items ?? []).map((item) => ({
		url: item.url_from.slice(0, 2000),
		domain: bareDomain(item.domain_from),
		title: clip(item.page_from_title, 500),
		target: clip(item.url_to, 2000),
		anchor: clip(item.anchor, 500),
		dofollow: item.dofollow ?? null,
		strength: outOf100(item.page_from_rank),
		firstSeen: dayOf(item.first_seen),
		lastSeen: dayOf(item.last_seen),
		state: lost ? "lost" : item.is_new ? "new" : "live",
	}));
}

const bareDomain = (domain: string) =>
	domain
		.toLowerCase()
		.replace(/^www\./, "")
		.slice(0, 255);

/** `www.` and bare hosts are listed apart but are one site to the reader. */
function toDomains(result: z.infer<typeof domainsSchema> | null): ReferringDomain[] {
	const merged = new Map<string, ReferringDomain>();
	for (const item of result?.items ?? []) {
		if (!item.domain) continue;
		const domain = bareDomain(item.domain);
		const next = {
			domain,
			links: whole(item.backlinks),
			strength: outOf100(item.rank),
			firstSeen: dayOf(item.first_seen),
		};
		const current = merged.get(domain);
		if (current) current.links += next.links;
		else merged.set(domain, next);
	}
	return [...merged.values()];
}

export async function fetchBacklinks({ domain, now }: { domain: string; now: Date }): Promise<BacklinkData> {
	const target = {
		target: domain,
		include_subdomains: true,
		exclude_internal_backlinks: true,
		rank_scale: "one_hundred",
	};
	const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - HISTORY_MONTHS + 1, 1));
	const summary = await ask("backlinks/summary/live", target, summarySchema);
	// Asked first and alone: an account without the subscription fails once, not six times.
	if (!summary?.backlinks) {
		return {
			version: 1,
			kind: "backlinks",
			total: 0,
			domains: 0,
			strength: null,
			links: [],
			referringDomains: [],
			anchors: [],
			months: [],
		};
	}
	const [live, lost, domains, anchors, months] = await Promise.all([
		ask(
			"backlinks/backlinks/live",
			{ ...target, mode: "one_per_domain", limit: LINK_LIMIT, order_by: ["rank,desc"] },
			linksSchema,
		),
		ask(
			"backlinks/backlinks/live",
			{
				...target,
				mode: "one_per_domain",
				backlinks_status_type: "lost",
				limit: LOST_LIMIT,
				order_by: ["last_seen,desc"],
			},
			linksSchema,
		),
		ask("backlinks/referring_domains/live", { ...target, limit: MAX_DOMAINS, order_by: ["rank,desc"] }, domainsSchema),
		ask("backlinks/anchors/live", { ...target, limit: ANCHOR_LIMIT, order_by: ["backlinks,desc"] }, anchorsSchema),
		ask(
			"backlinks/timeseries_new_lost_summary/live",
			{ target: domain, include_subdomains: true, group_range: "month", date_from: from.toISOString().slice(0, 10) },
			monthsSchema,
		),
	]);
	return {
		version: 1,
		kind: "backlinks",
		total: whole(summary.backlinks),
		domains: whole(summary.referring_domains),
		strength: outOf100(summary.rank),
		links: [...toLinks(live, false), ...toLinks(lost, true)],
		referringDomains: toDomains(domains),
		anchors: (anchors?.items ?? []).map(
			(item): AnchorText => ({
				text: clip(item.anchor, 500) ?? "",
				links: whole(item.backlinks),
				domains: whole(item.referring_domains),
			}),
		),
		months: (months?.items ?? [])
			.map(
				(item): LinkMonth => ({
					month: item.date.slice(0, 7),
					gained: whole(item.new_backlinks),
					lost: whole(item.lost_backlinks),
				}),
			)
			.sort((a, b) => a.month.localeCompare(b.month)),
	};
}

export const canCheckSearch = isDataforseoConfigured;
