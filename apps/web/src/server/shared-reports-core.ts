import { randomBytes } from "node:crypto";
import { getModelMeta } from "@workspace/config/models";
import { db } from "@workspace/lib/db/db";
import { brandActions, brands, competitors, sharedReports } from "@workspace/lib/db/schema";
import { and, desc, eq, gt, isNotNull, isNull, or, sql } from "drizzle-orm";
import { getCitationDomainPage, getCitationTotals } from "@/lib/citation-read";
import { isBrandedPrompt } from "@/lib/prompt-tags";
import { valueTable } from "@/lib/prompt-value";
import {
	measuredOrNull,
	previousPeriod,
	type QuestionInput,
	questionSides,
	type ReportSection,
	type ReportSnapshot,
	type RunCount,
	rateOf,
	reportSnapshotSchema,
	rivalRows,
	trendSteps,
} from "@/lib/report-snapshot";
import {
	getMentionTotals,
	getPerPromptDailyCompetitors,
	getPerPromptRunStats,
	getRunsByModel,
	getVisibilityDailyAggregate,
	type ModelRunSums,
	type PerPromptDailyCompetitorRow,
} from "@/lib/rollup-read";
import { calendarDayInTimezone } from "@/lib/timezone-utils";
import { ownedDomains } from "@/server/brand-domains";
import { type ResolvedPrompt, resolveFilteredPrompts } from "@/server/prompt-resolution";
import { getValueRows, getValueSettings } from "@/server/value-core";

const TOP_SOURCES = 8;
const MAX_ACTIONS = 15;

export interface ReportRequest {
	brandId: string;
	title: string;
	note: string;
	from: string;
	to: string;
	timezone: string;
	sections: ReportSection[];
}

interface Scope {
	brandId: string;
	from: string;
	to: string;
	timezone: string;
	promptIds: string[];
}

async function totalsIn(scope: Scope): Promise<RunCount> {
	if (scope.promptIds.length === 0) return { runs: 0, mentions: 0 };
	const totals = await getMentionTotals(scope);
	return { runs: totals.runs, mentions: totals.brand_mentioned_runs };
}

async function trackedMentions(scope: Scope): Promise<PerPromptDailyCompetitorRow[]> {
	if (scope.promptIds.length === 0) return [];
	const [rows, tracked] = await Promise.all([
		getPerPromptDailyCompetitors(scope),
		db.select({ name: competitors.name }).from(competitors).where(eq(competitors.brandId, scope.brandId)),
	]);
	const names = new Set(tracked.map((row) => row.name));
	return rows.filter((row) => names.has(row.competitor));
}

function sumBy<T>(rows: T[], key: (row: T) => string, amount: (row: T) => number): Map<string, number> {
	const sums = new Map<string, number>();
	for (const row of rows) sums.set(key(row), (sums.get(key(row)) ?? 0) + amount(row));
	return sums;
}

function topRivals(rows: PerPromptDailyCompetitorRow[]): Map<string, { name: string; mentions: number }> {
	const top = new Map<string, { name: string; mentions: number }>();
	const sums = sumBy(
		rows,
		(row) => JSON.stringify([row.prompt_id, row.competitor]),
		(row) => row.runs,
	);
	for (const [key, mentions] of sums) {
		const [promptId, name] = JSON.parse(key) as [string, string];
		if (mentions > (top.get(promptId)?.mentions ?? 0)) top.set(promptId, { name, mentions });
	}
	return top;
}

async function questionSection(scope: Scope, prompts: ResolvedPrompt[], rivals: PerPromptDailyCompetitorRow[]) {
	const stats = new Map((await getPerPromptRunStats(scope)).map((row) => [row.prompt_id, row]));
	const rivalOf = topRivals(rivals);
	const inputs = prompts.map(
		(prompt): QuestionInput => ({
			text: prompt.value,
			branded: isBrandedPrompt(prompt),
			runs: stats.get(prompt.id)?.runs ?? 0,
			mentions: stats.get(prompt.id)?.brand_mentioned_runs ?? 0,
			rival: rivalOf.get(prompt.id) ?? null,
		}),
	);
	return questionSides(inputs);
}

function byAssistant(rows: ModelRunSums[]): Map<string, RunCount> {
	const sums = new Map<string, RunCount>();
	for (const row of rows) {
		const name = getModelMeta(row.model).label;
		const current = sums.get(name) ?? { runs: 0, mentions: 0 };
		sums.set(name, { runs: current.runs + row.runs, mentions: current.mentions + row.brand_mentioned_runs });
	}
	return sums;
}

async function assistantSection(scope: Scope, before: Scope): Promise<ReportSnapshot["assistants"]> {
	const [now, earlier] = await Promise.all([getRunsByModel(scope), getRunsByModel(before)]);
	const previous = byAssistant(earlier);
	return [...byAssistant(now)]
		.map(([name, sum]) => ({
			name,
			runs: sum.runs,
			rate: rateOf(sum) ?? 0,
			previous: rateOf(previous.get(name) ?? { runs: 0, mentions: 0 }),
		}))
		.sort((a, b) => b.rate - a.rate || b.runs - a.runs);
}

async function sourceSection(scope: Scope): Promise<ReportSnapshot["sources"]> {
	const owned = await ownedDomains(scope.brandId);
	const [page, totals] = await Promise.all([
		getCitationDomainPage(scope, scope, owned, {}, TOP_SOURCES, 0),
		getCitationTotals(scope),
	]);
	return page.rows.map((row) => ({
		domain: row.domain,
		owner: row.category === "brand" ? "brand" : row.category === "competitor" ? "rival" : "other",
		citations: row.count,
		share: totals.citations > 0 ? Math.min(1, row.count / totals.citations) : 0,
	}));
}

/** Work finished in the period, with the mention rate on its questions when it started and since it was done. */
async function actionSection(scope: Scope): Promise<ReportSnapshot["actions"]> {
	const rows = await db
		.select({
			title: brandActions.title,
			promptIds: brandActions.promptIds,
			baselineVisibility: brandActions.baselineVisibility,
			baselineRuns: brandActions.baselineRuns,
			completedAt: brandActions.completedAt,
		})
		.from(brandActions)
		.where(
			and(
				eq(brandActions.brandId, scope.brandId),
				eq(brandActions.status, "done"),
				isNotNull(brandActions.completedAt),
				sql`(${brandActions.completedAt} AT TIME ZONE ${scope.timezone})::date BETWEEN ${scope.from}::date AND ${scope.to}::date`,
			),
		)
		.orderBy(desc(brandActions.completedAt))
		.limit(MAX_ACTIONS);
	return Promise.all(
		rows.map(async (row) => {
			const completedAt = row.completedAt ?? new Date();
			const since = await totalsIn({ ...scope, from: completedAt.toISOString(), promptIds: row.promptIds });
			return {
				title: row.title,
				finished: calendarDayInTimezone(scope.timezone, completedAt),
				before: measuredOrNull({ rate: row.baselineVisibility, runs: row.baselineRuns }),
				after: measuredOrNull({ rate: rateOf(since), runs: since.runs }),
			};
		}),
	);
}

async function valueSection(scope: Scope, prompts: ResolvedPrompt[]): Promise<ReportSnapshot["value"]> {
	const [settings, rows] = await Promise.all([
		getValueSettings(scope.brandId),
		getValueRows(scope.brandId, scope, prompts),
	]);
	const { totals } = valueTable(rows, settings.clickRate);
	return totals.valued === 0 ? null : { currency: settings.currency, clickRate: settings.clickRate, ...totals };
}

export async function buildReport(request: ReportRequest): Promise<ReportSnapshot> {
	const { brandId, from, to, timezone } = request;
	const wants = new Set(request.sections);
	const [[brand], prompts] = await Promise.all([
		db.select({ name: brands.name }).from(brands).where(eq(brands.id, brandId)).limit(1),
		resolveFilteredPrompts(brandId, {}),
	]);
	const scope: Scope = { brandId, from, to, timezone, promptIds: prompts.map((prompt) => prompt.id) };
	const earlier = previousPeriod(from, to);
	const before = { ...scope, ...earlier };

	const [now, previous, rivals, daily] = await Promise.all([
		totalsIn(scope),
		totalsIn(before),
		wants.has("rivals") || wants.has("questions") ? trackedMentions(scope) : [],
		wants.has("trend") ? getVisibilityDailyAggregate(scope, []) : [],
	]);
	const [assistants, questions, sources, actions, value] = await Promise.all([
		wants.has("assistants") ? assistantSection(scope, before) : null,
		wants.has("questions") ? questionSection(scope, prompts, rivals) : null,
		wants.has("sources") ? sourceSection(scope) : null,
		wants.has("actions") ? actionSection(scope) : null,
		wants.has("value") ? valueSection(scope, prompts) : null,
	]);
	const name = brand?.name ?? "";
	return reportSnapshotSchema.parse({
		version: 1,
		brand: name,
		title: request.title,
		note: request.note,
		from,
		to,
		made: calendarDayInTimezone(timezone),
		headline: {
			...now,
			questions: prompts.length,
			previous: previous.runs > 0 ? { ...earlier, ...previous } : null,
		},
		trend: wants.has("trend")
			? trendSteps(
					daily.map((row) => ({
						date: row.date,
						runs: row.actual_branded_runs + row.actual_nonbranded_runs,
						mentions: row.actual_branded_mentioned + row.actual_nonbranded_mentioned,
					})),
					from,
					to,
				)
			: null,
		rivals: wants.has("rivals")
			? rivalRows(
					name,
					now,
					[
						...sumBy(
							rivals,
							(row) => row.competitor,
							(row) => row.runs,
						),
					].map(([rival, mentions]) => ({ name: rival, mentions })),
				)
			: null,
		assistants,
		questions,
		sources,
		actions,
		value,
	});
}

/** 192 random bits, so a link can't be guessed or counted up to. */
export function newReportToken(): string {
	return randomBytes(24).toString("base64url");
}

export function isReportToken(token: string): boolean {
	return /^[A-Za-z0-9_-]{32}$/.test(token);
}

/** Null alike for a link that never existed, has expired or was revoked. */
export async function openSharedReport(
	token: string,
): Promise<{ id: string; brandId: string; snapshot: ReportSnapshot } | null> {
	if (!isReportToken(token)) return null;
	const [row] = await db
		.select({ id: sharedReports.id, brandId: sharedReports.brandId, snapshot: sharedReports.snapshot })
		.from(sharedReports)
		.where(
			and(
				eq(sharedReports.token, token),
				isNull(sharedReports.revokedAt),
				or(isNull(sharedReports.expiresAt), gt(sharedReports.expiresAt, sql`now()`)),
			),
		)
		.limit(1);
	const snapshot = reportSnapshotSchema.safeParse(row?.snapshot);
	return row && snapshot.success ? { id: row.id, brandId: row.brandId, snapshot: snapshot.data } : null;
}

export async function countReportView(id: string): Promise<void> {
	await db
		.update(sharedReports)
		.set({ views: sql`${sharedReports.views} + 1` })
		.where(eq(sharedReports.id, id));
}

/** Chat apps and search engines fetch a link before anyone has read it. */
export function isLinkPreview(userAgent: string | null): boolean {
	return (
		!userAgent ||
		/bot|crawl|spider|preview|facebookexternalhit|whatsapp|slack|telegram|skype|curl|wget/i.test(userAgent)
	);
}
