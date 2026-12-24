import { dedupeKey } from "@workspace/lib/bulk-prompts";
import { z } from "zod";
import { type CsvValue, fromCsvCell, parseCsv, toCsv } from "@/lib/csv";

export const MAX_FACTS = 150;
export const MAX_TOPIC = 80;
export const MAX_STATEMENT = 500;

const sourceUrlSchema = z
	.url({ protocol: /^https?$/ })
	.max(2000)
	.nullable();

export const factSchema = z.object({
	topic: z.string().trim().min(1).max(MAX_TOPIC),
	statement: z.string().trim().min(1).max(MAX_STATEMENT),
	sourceUrl: sourceUrlSchema,
});
export type FactDraft = z.infer<typeof factSchema>;

export interface FactImport {
	added: FactDraft[];
	duplicates: number;
	/** Lines with no topic or statement, too long, or with a source that isn't a web address. */
	unusable: string[];
	overLimit: number;
}

const factKey = (fact: Pick<FactDraft, "topic" | "statement">) =>
	`${dedupeKey(fact.topic)}|${dedupeKey(fact.statement)}`;

/** Accepts `shop.example/warranty` as people paste it; anything else that isn't a web address is null. */
export function toSourceUrl(value: string): string | null {
	const text = value.trim();
	if (!text) return null;
	const url = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`;
	const parsed = sourceUrlSchema.safeParse(url);
	return parsed.success && parsed.data && new URL(parsed.data).hostname.includes(".") ? parsed.data : null;
}

interface Candidate {
	raw: string;
	topic: string;
	statement: string;
	source: string;
}

function collect(candidates: Candidate[], existing: readonly Pick<FactDraft, "topic" | "statement">[]): FactImport {
	const seen = new Set(existing.map(factKey));
	const room = Math.max(0, MAX_FACTS - existing.length);
	const result: FactImport = { added: [], duplicates: 0, unusable: [], overLimit: 0 };
	for (const { raw, topic, statement, source } of candidates) {
		const sourceUrl = toSourceUrl(source);
		const fact = factSchema.safeParse({ topic, statement, sourceUrl });
		if (!fact.success || (source.trim() && !sourceUrl)) {
			result.unusable.push(raw);
			continue;
		}
		const key = factKey(fact.data);
		if (seen.has(key)) result.duplicates++;
		else if (result.added.length >= room) result.overLimit++;
		else {
			seen.add(key);
			result.added.push(fact.data);
		}
	}
	return result;
}

/** One fact per line, as `Topic: statement`. */
export function parseFactLines(
	text: string,
	existing: readonly Pick<FactDraft, "topic" | "statement">[] = [],
): FactImport {
	const candidates = text
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean)
		.map((raw) => {
			const line = raw.replace(/^[-*•]\s+/, "");
			// A web address has a colon too, but no topic in front of it.
			const split = line.match(/^([^:：]+)[:：](?!\/\/)\s*(.+)$/);
			return { raw, topic: split?.[1] ?? "", statement: split?.[2] ?? "", source: "" };
		});
	return collect(candidates, existing);
}

const HEADERS = ["topic", "statement", "source"];

export function factsToCsv(facts: FactDraft[]): string {
	const rows: CsvValue[][] = facts.map((fact) => [fact.topic, fact.statement, fact.sourceUrl]);
	return toCsv(HEADERS, rows);
}

/** Columns are found by their heading, or taken as topic, statement, source when there is none. */
export function parseFactsCsv(
	text: string,
	existing: readonly Pick<FactDraft, "topic" | "statement">[] = [],
): FactImport {
	const [first = [], ...rest] = parseCsv(text);
	const names = first.map((cell) => cell.trim().toLowerCase());
	const headed = names.includes("statement") || names.includes("topic");
	const columnOf = (name: string, fallback: number) =>
		headed ? names.findIndex((heading) => heading === name || heading.startsWith(`${name} `)) : fallback;
	const [topic, statement, source] = HEADERS.map(columnOf);
	const cell = (row: string[], column: number) => fromCsvCell(row[column] ?? "").trim();
	return collect(
		(headed ? rest : [first, ...rest]).map((row) => ({
			raw: row.join(", "),
			topic: cell(row, topic),
			statement: cell(row, statement),
			source: cell(row, source),
		})),
		existing,
	);
}
