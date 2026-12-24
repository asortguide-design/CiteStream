/**
 * Compares one period with the equal one before it, from counts alone. A move is reported only when both
 * periods hold enough answers, it is big enough to matter, and it is bigger than chance would explain.
 */
import type {
	CompetitorTotal,
	ModelRunSums,
	PerPromptCitationDomainRow,
	PerPromptRunStats,
	RunSums,
} from "@/lib/rollup-read";
import { type AssessmentSums, sentimentCounts, sentimentTotal, sumAssessments } from "@/lib/sentiment";

export const CHANGE_KINDS = ["question", "rival", "source", "assistant", "sentiment"] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];
export type SourceOwner = "brand" | "competitor" | null;

/** Answers a period needs, for a question or in all, before it's compared. */
export const MIN_ANSWERS = 10;
export const MIN_PERIOD_ANSWERS = 30;
const MIN_CITATIONS = 5;
const MIN_MOVE = { question: 0.1, rival: 0.05, assistant: 0.07, sentiment: 0.08 };
/** 95% confidence that the two periods differ. */
const MIN_Z = 1.96;

export interface PeriodChange {
	/** Stable from one load to the next, so a finding put on the board is recognised. */
	id: string;
	kind: ChangeKind;
	/** For the tracked brand: a rival rising is a loss. */
	direction: "gain" | "loss";
	/** The question, company, domain or model id; empty for the brand's sentiment overall. */
	subject: string;
	promptId: string | null;
	owner: SourceOwner;
	/** Fractions of 1, except a source's, which are citation counts. */
	before: number;
	after: number;
	answersBefore: number;
	answersAfter: number;
	importance: number;
}

export interface PeriodCounts {
	questions: PerPromptRunStats[];
	rivals: CompetitorTotal[];
	models: ModelRunSums[];
	citations: PerPromptCitationDomainRow[];
}

export interface PeriodComparison {
	prompts: { id: string; value: string }[];
	before: PeriodCounts;
	after: PeriodCounts;
	ownerOf: (domain: string) => SourceOwner;
}

interface Sample {
	n: number;
	mean: number;
	/** Of one answer. */
	variance: number;
}

const share = (hits: number, n: number): Sample => {
	const mean = n > 0 ? hits / n : 0;
	return { n, mean, variance: mean * (1 - mean) };
};

function sentimentSample(sums: AssessmentSums): Sample {
	const counts = sentimentCounts(sums);
	const n = sentimentTotal(counts);
	if (n === 0) return { n, mean: 0, variance: 0 };
	const half = counts.neutral + counts.mixed;
	const mean = (counts.positive + half / 2) / n;
	return { n, mean, variance: (counts.positive + half / 4) / n - mean ** 2 };
}

export function isRealMove(before: Sample, after: Sample, minAnswers: number, minMove: number): boolean {
	if (before.n < minAnswers || after.n < minAnswers) return false;
	const move = Math.abs(after.mean - before.mean);
	// Rounded, since 0.6 - 0.5 falls a hair short of 0.1.
	if (Math.round(move * 1e6) / 1e6 < minMove) return false;
	const pooled = (before.variance * before.n + after.variance * after.n) / (before.n + after.n);
	const spread = (after.mean - before.mean) ** 2 * ((before.n * after.n) / (before.n + after.n) ** 2);
	const error = Math.sqrt((pooled + spread) * (1 / before.n + 1 / after.n));
	return error === 0 || move / error >= MIN_Z;
}

const WEIGHT: Record<ChangeKind, number> = { question: 1, rival: 1.4, source: 1.2, assistant: 1.5, sentiment: 1.1 };

function change(
	kind: ChangeKind,
	key: string,
	before: Sample,
	after: Sample,
	fields: Pick<PeriodChange, "direction" | "subject"> & Partial<PeriodChange>,
): PeriodChange {
	// A swing on a handful of answers matters less than the same swing on many.
	const evidence = Math.min(1, Math.sqrt(Math.min(before.n, after.n) / 60));
	const move = Math.abs(after.mean - before.mean) * 100;
	return {
		id: `${kind}:${fields.direction}:${key}`,
		kind,
		promptId: null,
		owner: null,
		before: before.mean,
		after: after.mean,
		answersBefore: before.n,
		answersAfter: after.n,
		importance: move * evidence * WEIGHT[kind] * (fields.direction === "loss" ? 1.15 : 1),
		...fields,
	};
}

const mentionShare = (row?: RunSums) => share(row?.brand_mentioned_runs ?? 0, row?.runs ?? 0);

function byKey<T>(rows: readonly T[], keyOf: (row: T) => string): Map<string, T> {
	return new Map(rows.map((row) => [keyOf(row), row]));
}

/** Prompts that ran in both periods. Any other would move the totals just by being added or switched off. */
export function comparablePromptIds(before: PerPromptRunStats[], after: PerPromptRunStats[]): string[] {
	const ran = new Set(before.filter((row) => row.runs > 0).map((row) => row.prompt_id));
	return after.filter((row) => row.runs > 0 && ran.has(row.prompt_id)).map((row) => row.prompt_id);
}

const answers = (counts: PeriodCounts) => counts.questions.reduce((sum, row) => sum + row.runs, 0);

function questionChanges({ prompts, before, after }: PeriodComparison): PeriodChange[] {
	const earlier = byKey(before.questions, (row) => row.prompt_id);
	const later = byKey(after.questions, (row) => row.prompt_id);
	return prompts.flatMap(({ id, value }) => {
		const from = earlier.get(id);
		const to = later.get(id);
		if (!from || !to) return [];
		const found: PeriodChange[] = [];
		const named = [mentionShare(from), mentionShare(to)] as const;
		if (isRealMove(...named, MIN_ANSWERS, MIN_MOVE.question)) {
			const direction = named[1].mean > named[0].mean ? "gain" : "loss";
			found.push(change("question", id, ...named, { direction, subject: value, promptId: id }));
		}
		const tone = [sentimentSample(from), sentimentSample(to)] as const;
		if (isRealMove(...tone, MIN_ANSWERS, MIN_MOVE.sentiment)) {
			const direction = tone[1].mean > tone[0].mean ? "gain" : "loss";
			found.push(change("sentiment", id, ...tone, { direction, subject: value, promptId: id }));
		}
		return found;
	});
}

function overallSentimentChange({ before, after }: PeriodComparison): PeriodChange[] {
	const from = sentimentSample(sumAssessments(before.questions));
	const to = sentimentSample(sumAssessments(after.questions));
	if (!isRealMove(from, to, MIN_PERIOD_ANSWERS, MIN_MOVE.sentiment / 2)) return [];
	const direction = to.mean > from.mean ? "gain" : "loss";
	const overall = change("sentiment", "all", from, to, { direction, subject: "" });
	// Every answer that mentions the brand moved, not one question's.
	return [{ ...overall, importance: overall.importance * 2 }];
}

function rivalChanges({ before, after }: PeriodComparison): PeriodChange[] {
	const earlier = byKey(before.rivals, (row) => row.competitor);
	const later = byKey(after.rivals, (row) => row.competitor);
	const [ranBefore, ranAfter] = [answers(before), answers(after)];
	return [...new Set([...earlier.keys(), ...later.keys()])].flatMap((name) => {
		const from = share(earlier.get(name)?.runs ?? 0, ranBefore);
		const to = share(later.get(name)?.runs ?? 0, ranAfter);
		if (!isRealMove(from, to, MIN_PERIOD_ANSWERS, MIN_MOVE.rival)) return [];
		return [change("rival", name, from, to, { direction: to.mean > from.mean ? "loss" : "gain", subject: name })];
	});
}

function assistantChanges({ before, after }: PeriodComparison): PeriodChange[] {
	const earlier = byKey(before.models, (row) => row.model);
	return after.models.flatMap((row) => {
		const from = mentionShare(earlier.get(row.model));
		const to = mentionShare(row);
		if (!isRealMove(from, to, MIN_PERIOD_ANSWERS, MIN_MOVE.assistant)) return [];
		const direction = to.mean > from.mean ? "gain" : "loss";
		return [change("assistant", row.model, from, to, { direction, subject: row.model })];
	});
}

/** Google's own result pages are links back into the search, not a source it relied on. */
const isGoogle = (domain: string) => /(^|\.)google\.[a-z.]+$/.test(domain);

function citationCounts(rows: PerPromptCitationDomainRow[]): Map<string, number> {
	const counts = new Map<string, number>();
	for (const row of rows) {
		if (!isGoogle(row.domain)) counts.set(row.domain, (counts.get(row.domain) ?? 0) + row.count);
	}
	return counts;
}

const OWNER_WEIGHT = { brand: 3, competitor: 2, other: 1 };

function sourceChanges({ before, after, ownerOf }: PeriodComparison): PeriodChange[] {
	const [earlier, later] = [citationCounts(before.citations), citationCounts(after.citations)];
	const [ranBefore, ranAfter] = [answers(before), answers(after)];
	return [...new Set([...earlier.keys(), ...later.keys()])].flatMap((domain) => {
		const [from, to] = [earlier.get(domain) ?? 0, later.get(domain) ?? 0];
		if ((from > 0 && to > 0) || Math.max(from, to) < MIN_CITATIONS) return [];
		const cited = [share(Math.min(from, ranBefore), ranBefore), share(Math.min(to, ranAfter), ranAfter)] as const;
		if (!isRealMove(...cited, MIN_PERIOD_ANSWERS, 0)) return [];
		const owner = ownerOf(domain);
		// A rival's page appearing in answers is the one new source that is bad news.
		const direction = to > 0 === (owner !== "competitor") ? "gain" : "loss";
		const found = change("source", domain, ...cited, { direction, subject: domain, owner });
		return [{ ...found, before: from, after: to, importance: found.importance * OWNER_WEIGHT[owner ?? "other"] }];
	});
}

/** Most important first. */
export function comparePeriods(input: PeriodComparison): PeriodChange[] {
	return [
		...questionChanges(input),
		...overallSentimentChange(input),
		...rivalChanges(input),
		...assistantChanges(input),
		...sourceChanges(input),
	].sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id));
}

/** The equal-length run of days ending the day before `from`. Days are `YYYY-MM-DD`. */
export function previousDays(from: string, to: string): { from: string; to: string; days: number } {
	const day = 86_400_000;
	const start = Date.parse(`${from}T00:00:00Z`);
	const days = Math.round((Date.parse(`${to}T00:00:00Z`) - start) / day) + 1;
	const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
	return { from: iso(start - days * day), to: iso(start - day), days };
}
