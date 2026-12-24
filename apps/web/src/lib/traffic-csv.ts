import { type AssistantId, assistantFromSource, landingPath } from "@/lib/ai-referrers";
import { fromCsvCell, parseCsv } from "@/lib/csv";
import { parseAmount } from "@/lib/prompt-value";

export const TRAFFIC_CSV_COLUMNS = ["date", "source", "landing_page", "sessions", "conversions", "revenue"] as const;
export const MAX_TRAFFIC_ROWS = 20_000;

export type TrafficCsvProblem = "bad_date" | "future_date" | "bad_sessions" | "bad_conversions" | "bad_revenue";

export interface TrafficRow {
	day: string;
	assistant: AssistantId;
	landingPage: string;
	sessions: number;
	conversions: number;
	revenue: number;
}

export interface TrafficCsvResult {
	fileProblem: "empty" | "missing_columns" | "too_many_rows" | null;
	/** One row per day, assistant and page; repeats in the file are added up. */
	rows: TrafficRow[];
	/** Rows whose source isn't an AI assistant, which a full analytics export mostly is. */
	otherSources: number;
	errors: { line: number; problem: TrafficCsvProblem; value: string }[];
}

const COLUMN_NAMES: Record<(typeof TRAFFIC_CSV_COLUMNS)[number], string[]> = {
	date: ["date", "day"],
	source: ["source", "session_source", "session_source_medium", "referrer"],
	landing_page: ["landing_page", "landing_page_query_string", "page"],
	sessions: ["sessions", "visits"],
	conversions: ["conversions", "key_events"],
	revenue: ["revenue", "total_revenue"],
};

const columnKey = (name: string) =>
	name
		.trim()
		.toLowerCase()
		.replace(/[^a-z]+/g, "_")
		.replace(/^_|_$/g, "");

/** `YYYY-MM-DD`, or the `YYYYMMDD` Google Analytics writes. Other orders are ambiguous, so they are refused. */
export function parseDay(raw: string): string | null {
	const match = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(raw.trim());
	if (!match) return null;
	const day = `${match[1]}-${match[2]}-${match[3]}`;
	const parsed = new Date(`${day}T00:00:00Z`);
	return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(day) ? day : null;
}

type Columns = Record<(typeof TRAFFIC_CSV_COLUMNS)[number], number>;

function findColumns(header: string[]): Columns | null {
	const names = header.map(columnKey);
	const at = Object.fromEntries(
		TRAFFIC_CSV_COLUMNS.map((column) => [column, names.findIndex((name) => COLUMN_NAMES[column].includes(name))]),
	) as Columns;
	return at.date < 0 || at.source < 0 || at.sessions < 0 ? null : at;
}

type Cells = Record<(typeof TRAFFIC_CSV_COLUMNS)[number], string>;

function readRow(
	cells: Cells,
	assistant: AssistantId,
	today: string,
): TrafficRow | { problem: TrafficCsvProblem; value: string } {
	const day = parseDay(cells.date);
	if (!day) return { problem: "bad_date", value: cells.date };
	if (day > today) return { problem: "future_date", value: cells.date };
	const sessions = parseAmount(cells.sessions);
	if (sessions === null || !Number.isInteger(sessions) || sessions > 2_000_000_000) {
		return { problem: "bad_sessions", value: cells.sessions };
	}
	const conversions = cells.conversions ? parseAmount(cells.conversions) : 0;
	if (conversions === null) return { problem: "bad_conversions", value: cells.conversions };
	const revenue = cells.revenue ? parseAmount(cells.revenue) : 0;
	if (revenue === null) return { problem: "bad_revenue", value: cells.revenue };
	return { day, assistant, landingPage: landingPath(cells.landing_page), sessions, conversions, revenue };
}

/** Rows that share a day, assistant and page become one. */
export function mergeTrafficRows(rows: TrafficRow[]): TrafficRow[] {
	const merged = new Map<string, TrafficRow>();
	for (const row of rows) {
		const key = JSON.stringify([row.day, row.assistant, row.landingPage]);
		const current = merged.get(key);
		if (!current) merged.set(key, { ...row });
		else {
			current.sessions += row.sessions;
			current.conversions += row.conversions;
			current.revenue += row.revenue;
		}
	}
	return [...merged.values()];
}

export function readTrafficCsv(text: string, today: string): TrafficCsvResult {
	const result: TrafficCsvResult = { fileProblem: null, rows: [], otherSources: 0, errors: [] };
	const [header, ...lines] = parseCsv(text);
	if (!header || lines.length === 0) return { ...result, fileProblem: "empty" };
	const at = findColumns(header);
	if (!at) return { ...result, fileProblem: "missing_columns" };
	if (lines.length > MAX_TRAFFIC_ROWS) return { ...result, fileProblem: "too_many_rows" };

	const good: TrafficRow[] = [];
	for (const [index, line] of lines.entries()) {
		const cells = Object.fromEntries(
			TRAFFIC_CSV_COLUMNS.map((column) => [column, fromCsvCell(line[at[column]] ?? "").trim()]),
		) as Cells;
		const assistant = assistantFromSource(cells.source);
		if (!assistant) {
			result.otherSources++;
			continue;
		}
		const row = readRow(cells, assistant, today);
		if ("problem" in row) result.errors.push({ line: index + 2, ...row });
		else good.push(row);
	}
	return { ...result, rows: mergeTrafficRows(good) };
}
