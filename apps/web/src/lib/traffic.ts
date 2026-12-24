export const TRAFFIC_PROBLEMS = [
	"key_revoked",
	"no_access",
	"bad_property",
	"api_disabled",
	"quota",
	"unreachable",
	"too_large",
	"key_unreadable",
	"unknown",
] as const;
export type TrafficProblem = (typeof TRAFFIC_PROBLEMS)[number];

export function asTrafficProblem(value: string | null): TrafficProblem | null {
	if (value === null) return null;
	return (TRAFFIC_PROBLEMS as readonly string[]).includes(value) ? (value as TrafficProblem) : "unknown";
}

export const TRAFFIC_WINDOWS = [30, 90, 180] as const;
export type TrafficWindow = (typeof TRAFFIC_WINDOWS)[number];

export interface TrafficDay {
	day: string;
	assistant: string;
	sessions: number;
}

export interface TrafficSeries {
	assistant: string;
	sessions: number;
	/** One value per date, 0 where the assistant sent nobody. */
	values: number[];
}

/** Visits per assistant laid out over every date, busiest assistant first. */
export function trafficSeries(rows: TrafficDay[], dates: string[]): TrafficSeries[] {
	const at = new Map(dates.map((date, index) => [date, index]));
	const byAssistant = new Map<string, TrafficSeries>();
	for (const row of rows) {
		const index = at.get(row.day);
		if (index === undefined) continue;
		const series = byAssistant.get(row.assistant) ?? {
			assistant: row.assistant,
			sessions: 0,
			values: dates.map(() => 0),
		};
		series.values[index] += row.sessions;
		series.sessions += row.sessions;
		byAssistant.set(row.assistant, series);
	}
	return [...byAssistant.values()].sort((a, b) => b.sessions - a.sessions || a.assistant.localeCompare(b.assistant));
}

export interface WeekPoint {
	/** The week's first day. */
	from: string;
	to: string;
	visits: number;
	/** Null where nothing was asked that week. */
	mentionRate: number | null;
	runs: number;
}

/** Seven-day groups counted back from the last date, so the newest week is always a full one. */
export function weeklyPoints(
	dates: string[],
	visits: Map<string, number>,
	runs: Map<string, { runs: number; mentions: number }>,
): WeekPoint[] {
	const weeks: WeekPoint[] = [];
	for (let end = dates.length; end - 7 >= 0; end -= 7) {
		const week = dates.slice(end - 7, end);
		const asked = week.reduce(
			(sum, day) => {
				const found = runs.get(day);
				return { runs: sum.runs + (found?.runs ?? 0), mentions: sum.mentions + (found?.mentions ?? 0) };
			},
			{ runs: 0, mentions: 0 },
		);
		weeks.unshift({
			from: week[0],
			to: week[6],
			visits: week.reduce((sum, day) => sum + (visits.get(day) ?? 0), 0),
			mentionRate: asked.runs > 0 ? asked.mentions / asked.runs : null,
			runs: asked.runs,
		});
	}
	return weeks;
}

/** Re-read after this long, since Google Analytics itself keeps adjusting the last day or two. */
const STALE_AFTER_MS = 6 * 60 * 60 * 1000;
/** A connection that just failed is left alone for a while rather than retried on every page view. */
const RETRY_AFTER_MS = 30 * 60 * 1000;

export function shouldRefresh(
	connection: { lastSyncedAt: string | null; lastError: string | null; checkedAt: string },
	now: number,
): boolean {
	if (connection.lastError) return now - Date.parse(connection.checkedAt) > RETRY_AFTER_MS;
	return !connection.lastSyncedAt || now - Date.parse(connection.lastSyncedAt) > STALE_AFTER_MS;
}
