import { db } from "@workspace/lib/db/db";
import { brands, trafficConnections, trafficDaily } from "@workspace/lib/db/schema";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { landingPath } from "@/lib/ai-referrers";
import { queryPg } from "@/lib/analytics-sql";
import { getCitationUrlPage } from "@/lib/citation-read";
import { getVisibilityDailyAggregate } from "@/lib/rollup-read";
import { calendarDayInTimezone, shiftDateStr } from "@/lib/timezone-utils";
import { asTrafficProblem, type TrafficDay, type TrafficProblem } from "@/lib/traffic";
import type { TrafficRow } from "@/lib/traffic-csv";
import { ownedDomains } from "@/server/brand-domains";
import { fetchGa4Traffic } from "@/server/ga4-client";
import { encryptionReady, GoogleApiError, openServiceAccount } from "@/server/google-api";
import { resolveFilteredPrompts } from "@/server/prompt-resolution";
import { getValueSettings } from "@/server/value-core";

/** Each sync re-reads this whole stretch, so late corrections and a changed currency come through. */
export const SYNC_DAYS = 180;
const INSERT_CHUNK = 1000;

export const credentialContext = (brandId: string) => `traffic-connection:${brandId}`;

/** A day of slack on the end, since a property's own day can be ahead of UTC. */
export function syncRange(now = new Date()): { from: string; to: string } {
	const today = calendarDayInTimezone("UTC", now);
	return { from: shiftDateStr(today, { days: -(SYNC_DAYS - 1) }), to: shiftDateStr(today, { days: 1 }) };
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Two syncs or imports of one brand take turns, or each would insert what the other just did. */
const lockTraffic = (tx: Tx, brandId: string) =>
	tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`traffic:${brandId}`}, 0))`);

async function insertRows(tx: Tx, brandId: string, origin: "ga4" | "csv", rows: TrafficRow[]) {
	for (let at = 0; at < rows.length; at += INSERT_CHUNK) {
		await tx
			.insert(trafficDaily)
			.values(rows.slice(at, at + INSERT_CHUNK).map((row) => ({ ...row, brandId, origin })))
			.onConflictDoUpdate({
				target: [
					trafficDaily.brandId,
					trafficDaily.day,
					trafficDaily.assistant,
					trafficDaily.landingPage,
					trafficDaily.origin,
				],
				set: {
					sessions: sql`excluded.sessions`,
					conversions: sql`excluded.conversions`,
					revenue: sql`excluded.revenue`,
				},
			});
	}
}

export async function replaceSyncedRange(
	brandId: string,
	range: { from: string; to: string },
	rows: TrafficRow[],
): Promise<void> {
	await db.transaction(async (tx) => {
		await lockTraffic(tx, brandId);
		await tx
			.delete(trafficDaily)
			.where(
				and(
					eq(trafficDaily.brandId, brandId),
					eq(trafficDaily.origin, "ga4"),
					gte(trafficDaily.day, range.from),
					lte(trafficDaily.day, range.to),
				),
			);
		await insertRows(tx, brandId, "ga4", rows);
		await tx
			.update(trafficConnections)
			.set({ lastSyncedAt: new Date(), lastError: null, updatedAt: new Date() })
			.where(eq(trafficConnections.brandId, brandId));
	});
}

/** The same day, assistant and page imported again replaces what was there, so a file can be re-imported. */
export async function importTraffic(brandId: string, rows: TrafficRow[]): Promise<void> {
	await db.transaction(async (tx) => {
		await lockTraffic(tx, brandId);
		await insertRows(tx, brandId, "csv", rows);
	});
}

export async function dropSyncedVisits(brandId: string, tx: Tx): Promise<void> {
	await tx.delete(trafficDaily).where(and(eq(trafficDaily.brandId, brandId), eq(trafficDaily.origin, "ga4")));
}

/** The problem met, or null when the visits are up to date. */
export async function syncTraffic(brandId: string): Promise<TrafficProblem | null> {
	const [connection] = await db
		.select()
		.from(trafficConnections)
		.where(eq(trafficConnections.brandId, brandId))
		.limit(1);
	if (!connection) return null;
	try {
		const account = await openServiceAccount(credentialContext(brandId), connection.encryptedCredentials);
		const { currency } = await getValueSettings(brandId);
		const range = syncRange();
		const rows = await fetchGa4Traffic(account, connection.propertyId, { ...range, currency });
		await replaceSyncedRange(brandId, range, rows);
		return null;
	} catch (error) {
		if (!(error instanceof GoogleApiError)) throw error;
		await db
			.update(trafficConnections)
			.set({ lastError: error.problem, updatedAt: new Date() })
			.where(eq(trafficConnections.brandId, brandId));
		return error.problem;
	}
}

/**
 * One origin per day. From the first to the last day Google Analytics reports an AI visit, only its
 * rows count; an imported file fills the days outside that stretch.
 */
const countedRows = (brandId: string) => sql`
	covered AS (
		SELECT min(day) AS first_day, max(day) AS last_day
		FROM traffic_daily
		WHERE brand_id = ${brandId} AND origin = 'ga4'
	),
	counted AS (
		SELECT t.*
		FROM traffic_daily t, covered c
		WHERE t.brand_id = ${brandId}
			AND (t.origin = 'ga4' OR c.first_day IS NULL OR t.day < c.first_day OR t.day > c.last_day)
	)`;

export interface LandingPageRow {
	page: string;
	sessions: number;
	conversions: number;
	revenue: number;
	/** How many times AI answers cited the page in the same period. */
	citations: number;
}

export interface TrafficTotals {
	sessions: number;
	conversions: number;
	revenue: number;
}

export interface TrafficOverview {
	from: string;
	to: string;
	currency: string;
	connection: {
		propertyId: string;
		accountEmail: string;
		lastSyncedAt: string | null;
		lastError: TrafficProblem | null;
		checkedAt: string;
	} | null;
	/** Whether this deployment has the key it needs to store a connection safely. */
	canConnect: boolean;
	/** Any visits at all, in or out of the window. */
	hasVisits: boolean;
	/** Imported days left out because Google Analytics covers them. */
	skippedImportDays: number;
	totals: TrafficTotals;
	/** Null when nothing was recorded that far back, which isn't the same as no visits. */
	previous: TrafficTotals | null;
	days: TrafficDay[];
	pages: LandingPageRow[];
	visibility: { date: string; runs: number; mentions: number }[];
}

const TOP_PAGES = 15;

async function totalsBetween(brandId: string, from: string, to: string): Promise<TrafficTotals> {
	const [row] = await queryPg<TrafficTotals>(sql`
		WITH ${countedRows(brandId)}
		SELECT
			coalesce(sum(sessions), 0)::float AS sessions,
			coalesce(sum(conversions), 0)::float AS conversions,
			coalesce(sum(revenue), 0)::float AS revenue
		FROM counted WHERE day BETWEEN ${from}::date AND ${to}::date
	`);
	return row;
}

async function citedPaths(
	brandId: string,
	window: { from: string; to: string; timezone: string },
	promptIds: string[],
) {
	const owned = await ownedDomains(brandId);
	const scope = { ...window, brandId, promptIds };
	if (promptIds.length === 0 || owned.brandDomains.length === 0) return new Map<string, number>();
	const { rows } = await getCitationUrlPage(scope, scope, owned, { category: "brand" }, 1000, 0);
	const byPath = new Map<string, number>();
	for (const row of rows) {
		const path = landingPath(row.url);
		byPath.set(path, (byPath.get(path) ?? 0) + row.count);
	}
	return byPath;
}

export async function getTrafficOverview(brandId: string, days: number, timezone: string): Promise<TrafficOverview> {
	const to = calendarDayInTimezone(timezone);
	const from = shiftDateStr(to, { days: -(days - 1) });
	const before = { from: shiftDateStr(from, { days: -days }), to: shiftDateStr(from, { days: -1 }) };
	const prompts = await resolveFilteredPrompts(brandId, {});
	const promptIds = prompts.map((prompt) => prompt.id);

	const [settings, [connection], [extent], totals, previous, daily, pages, cited, visibility] = await Promise.all([
		getValueSettings(brandId),
		db
			.select({
				propertyId: trafficConnections.propertyId,
				accountEmail: trafficConnections.accountEmail,
				lastSyncedAt: trafficConnections.lastSyncedAt,
				lastError: trafficConnections.lastError,
				updatedAt: trafficConnections.updatedAt,
			})
			.from(trafficConnections)
			.innerJoin(brands, eq(brands.id, trafficConnections.brandId))
			.where(eq(trafficConnections.brandId, brandId))
			.limit(1),
		queryPg<{ first_day: string | null; skipped: number }>(sql`
			WITH ${countedRows(brandId)}
			SELECT
				(SELECT min(day)::text FROM counted) AS first_day,
				(
					SELECT count(DISTINCT t.day)::int FROM traffic_daily t, covered c
					WHERE t.brand_id = ${brandId} AND t.origin = 'csv' AND t.day BETWEEN c.first_day AND c.last_day
						AND t.day BETWEEN ${from}::date AND ${to}::date
				) AS skipped
		`),
		totalsBetween(brandId, from, to),
		totalsBetween(brandId, before.from, before.to),
		queryPg<TrafficDay>(sql`
			WITH ${countedRows(brandId)}
			SELECT day::text AS day, assistant, sum(sessions)::int AS sessions
			FROM counted WHERE day BETWEEN ${from}::date AND ${to}::date
			GROUP BY day, assistant
		`),
		queryPg<Omit<LandingPageRow, "citations">>(sql`
			WITH ${countedRows(brandId)}
			SELECT
				landing_page AS page,
				sum(sessions)::int AS sessions,
				sum(conversions)::float AS conversions,
				sum(revenue)::float AS revenue
			FROM counted WHERE day BETWEEN ${from}::date AND ${to}::date AND landing_page <> ''
			GROUP BY landing_page
			ORDER BY sessions DESC, landing_page
			LIMIT ${TOP_PAGES}
		`),
		citedPaths(brandId, { from, to, timezone }, promptIds),
		getVisibilityDailyAggregate({ brandId, from, to, timezone, promptIds }, []),
	]);

	return {
		from,
		to,
		currency: settings.currency,
		connection: connection
			? {
					propertyId: connection.propertyId,
					accountEmail: connection.accountEmail,
					lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null,
					lastError: asTrafficProblem(connection.lastError),
					checkedAt: connection.updatedAt.toISOString(),
				}
			: null,
		canConnect: encryptionReady(),
		hasVisits: extent?.first_day != null,
		skippedImportDays: extent?.skipped ?? 0,
		totals,
		previous: extent?.first_day != null && extent.first_day <= before.from ? previous : null,
		days: daily,
		pages: pages.map((page) => ({ ...page, citations: cited.get(page.page) ?? 0 })),
		visibility: visibility.map((row) => ({
			date: row.date,
			runs: row.actual_branded_runs + row.actual_nonbranded_runs,
			mentions: row.actual_branded_mentioned + row.actual_nonbranded_mentioned,
		})),
	};
}
