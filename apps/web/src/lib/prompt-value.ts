import { fromCsvCell, parseCsv, toCsv } from "@/lib/csv";

export const MAX_MONTHLY_SEARCHES = 1_000_000_000;
export const MAX_VALUE_PER_VISIT = 10_000_000;

export type ValueSource = "manual" | "estimate";

export interface ValueInputs {
	monthlySearches: number;
	valuePerVisit: number;
}

export interface PromptWorth {
	/** What the mentions the brand gets now may be worth a month. */
	worth: number;
	/** The same sum for the answers that leave the brand out. */
	missed: number;
}

/** Null unless every part is known: a question without inputs or answers is unvalued, not worth nothing. */
export function promptWorth(
	inputs: ValueInputs | null,
	mentionRate: number | null,
	clickRate: number,
): PromptWorth | null {
	if (!inputs || mentionRate === null) return null;
	const rate = Math.min(1, Math.max(0, mentionRate));
	const full = inputs.monthlySearches * clickRate * inputs.valuePerVisit;
	return { worth: full * rate, missed: full * (1 - rate) };
}

export interface ValueRow {
	promptId: string;
	question: string;
	inputs: (ValueInputs & { source: ValueSource }) | null;
	/** Null while the question has no answers in the window. */
	mentionRate: number | null;
	runs: number;
}

export interface ValuedRow extends ValueRow {
	worth: PromptWorth | null;
}

export interface ValueTotals extends PromptWorth {
	valued: number;
	notValued: number;
	/** Of the valued, how many rest on an AI estimate. */
	estimated: number;
}

/** Most left on the table first, and what can't be valued last. */
export function valueTable(rows: ValueRow[], clickRate: number): { rows: ValuedRow[]; totals: ValueTotals } {
	const valued = rows
		.map((row): ValuedRow => ({ ...row, worth: promptWorth(row.inputs, row.mentionRate, clickRate) }))
		.sort((a, b) => (b.worth?.missed ?? -1) - (a.worth?.missed ?? -1) || a.question.localeCompare(b.question));
	const totals: ValueTotals = { worth: 0, missed: 0, valued: 0, notValued: 0, estimated: 0 };
	for (const row of valued) {
		if (!row.worth) {
			totals.notValued++;
			continue;
		}
		totals.valued++;
		totals.worth += row.worth.worth;
		totals.missed += row.worth.missed;
		if (row.inputs?.source === "estimate") totals.estimated++;
	}
	return { rows: valued, totals };
}

/** Reads "1,200", "₹ 1,20,000" and "1200.50"; null for anything that isn't plainly a number. */
export function parseAmount(raw: string): number | null {
	const text = raw.replace(/[\s\u00a0]/g, "").replace(/^(?:[^\d.,+-]{1,4})/, "");
	if (!/^\+?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$|^\+?\.\d+$/.test(text)) return null;
	const value = Number(text.replaceAll(",", ""));
	return Number.isFinite(value) ? value : null;
}

export function parseSearches(raw: string): number | null {
	const value = parseAmount(raw);
	return value !== null && Number.isInteger(value) && value <= MAX_MONTHLY_SEARCHES ? value : null;
}

export function parseVisitValue(raw: string): number | null {
	const value = parseAmount(raw);
	return value !== null && value <= MAX_VALUE_PER_VISIT ? value : null;
}

export const VALUE_CSV_COLUMNS = ["prompt_id", "question", "monthly_searches", "value_per_visit"] as const;

export function valuesToCsv(rows: ValueRow[]): string {
	return toCsv(
		[...VALUE_CSV_COLUMNS],
		rows.map((row) => [row.promptId, row.question, row.inputs?.monthlySearches, row.inputs?.valuePerVisit]),
	);
}

export type ValueCsvProblem = "unknown_question" | "ambiguous_question" | "bad_searches" | "bad_value" | "repeated";

export interface ValueCsvResult {
	/** Set when the file as a whole can't be read. */
	fileProblem: "empty" | "missing_columns" | null;
	values: (ValueInputs & { promptId: string })[];
	/** Rows left blank on purpose, as an export has for unvalued questions. */
	blank: number;
	/** `line` counts from 1 with the header as line 1, as a spreadsheet numbers it. */
	errors: { line: number; question: string; problem: ValueCsvProblem }[];
}

const columnKey = (name: string) =>
	name
		.trim()
		.toLowerCase()
		.replace(/[^a-z]+/g, "_");
const questionKey = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");

type Prompts = readonly { id: string; question: string }[];

function promptFinder(prompts: Prompts) {
	const ids = new Set(prompts.map((prompt) => prompt.id));
	const byQuestion = new Map<string, { id: string }[]>();
	for (const prompt of prompts) {
		const key = questionKey(prompt.question);
		byQuestion.set(key, [...(byQuestion.get(key) ?? []), prompt]);
	}
	return (id: string, question: string): { promptId: string } | { problem: ValueCsvProblem } => {
		if (id) return ids.has(id) ? { promptId: id } : { problem: "unknown_question" };
		const found = byQuestion.get(questionKey(question)) ?? [];
		if (found.length === 1) return { promptId: found[0].id };
		return { problem: found.length === 0 ? "unknown_question" : "ambiguous_question" };
	};
}

interface ValueCsvColumns {
	id: number;
	question: number;
	searches: number;
	value: number;
}

function valueColumns(header: string[]): ValueCsvColumns | null {
	const names = header.map(columnKey);
	const at = {
		id: names.indexOf("prompt_id"),
		question: names.findIndex((name) => name === "question" || name === "prompt"),
		searches: names.indexOf("monthly_searches"),
		value: names.indexOf("value_per_visit"),
	};
	return at.searches < 0 || at.value < 0 || (at.id < 0 && at.question < 0) ? null : at;
}

type ParsedValue = (ValueInputs & { promptId: string }) | { problem: ValueCsvProblem };

function readValueRow(
	prompt: { promptId: string } | { problem: ValueCsvProblem },
	searches: string,
	value: string,
): ParsedValue {
	if ("problem" in prompt) return prompt;
	const monthlySearches = parseSearches(searches);
	if (monthlySearches === null) return { problem: "bad_searches" };
	const valuePerVisit = parseVisitValue(value);
	if (valuePerVisit === null) return { problem: "bad_value" };
	return { promptId: prompt.promptId, monthlySearches, valuePerVisit };
}

export function readValuesCsv(text: string, prompts: Prompts): ValueCsvResult {
	const result: ValueCsvResult = { fileProblem: null, values: [], blank: 0, errors: [] };
	const [header, ...lines] = parseCsv(text);
	if (!header || lines.length === 0) return { ...result, fileProblem: "empty" };
	const at = valueColumns(header);
	if (!at) return { ...result, fileProblem: "missing_columns" };

	const find = promptFinder(prompts);
	const seen = new Set<string>();
	const cell = (row: string[], index: number) => fromCsvCell(row[index] ?? "").trim();
	const filled = lines
		.map((row, index) => ({ row, line: index + 2 }))
		.filter(({ row }) => cell(row, at.searches) || cell(row, at.value));
	result.blank = lines.length - filled.length;
	for (const { row, line } of filled) {
		const question = cell(row, at.question);
		const parsed = readValueRow(find(cell(row, at.id), question), cell(row, at.searches), cell(row, at.value));
		if ("problem" in parsed) result.errors.push({ line, question, problem: parsed.problem });
		else if (seen.has(parsed.promptId)) result.errors.push({ line, question, problem: "repeated" });
		else {
			seen.add(parsed.promptId);
			result.values.push(parsed);
		}
	}
	return result;
}

/** The rows of an imported file that differ from what is stored. Saving the rest would turn untouched AI estimates into figures the user set. */
export function changedValues(read: ValueCsvResult["values"], rows: ValueRow[]): ValueCsvResult["values"] {
	const current = new Map(rows.map((row) => [row.promptId, row.inputs]));
	return read.filter((value) => {
		const inputs = current.get(value.promptId);
		return inputs?.monthlySearches !== value.monthlySearches || inputs.valuePerVisit !== value.valuePerVisit;
	});
}
