/**
 * What a shared report holds. The public page shows a parsed snapshot and nothing
 * else, so a field that isn't in this schema can't reach a reader.
 */
import { z } from "zod";
import { shiftDateStr } from "@/lib/timezone-utils";

export const REPORT_SECTIONS = ["trend", "rivals", "assistants", "questions", "sources", "actions", "value"] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];

/** Below this, a rate says more about chance than about the brand. */
export const FEW_ANSWERS = 20;
/** The least answers one question, assistant or action needs before its rate is shown. */
export const MIN_ANSWERS = 5;

const QUESTIONS_PER_SIDE = 5;
const MAX_RIVALS = 8;
const MAX_TREND_POINTS = 14;

const day = z.iso.date();
const rate = z.number().min(0).max(1);
const count = z.number().int().nonnegative();
const measured = z.object({ rate, runs: count });

const questionSchema = z.object({
	text: z.string(),
	rate,
	runs: count,
	rival: z.object({ name: z.string(), rate }).nullable(),
});

export const reportSnapshotSchema = z.object({
	version: z.literal(1),
	brand: z.string(),
	title: z.string(),
	note: z.string(),
	from: day,
	to: day,
	made: day,
	headline: z.object({
		runs: count,
		mentions: count,
		questions: count,
		previous: z.object({ from: day, to: day, runs: count, mentions: count }).nullable(),
	}),
	trend: z.array(z.object({ from: day, to: day, runs: count, rate: rate.nullable() })).nullable(),
	rivals: z.array(z.object({ name: z.string(), isBrand: z.boolean(), rate })).nullable(),
	assistants: z.array(z.object({ name: z.string(), runs: count, rate, previous: rate.nullable() })).nullable(),
	questions: z.object({ best: z.array(questionSchema), weakest: z.array(questionSchema) }).nullable(),
	sources: z
		.array(z.object({ domain: z.string(), owner: z.enum(["brand", "rival", "other"]), citations: count, share: rate }))
		.nullable(),
	actions: z
		.array(z.object({ title: z.string(), finished: day, before: measured.nullable(), after: measured.nullable() }))
		.nullable(),
	value: z
		.object({
			currency: z.string().length(3),
			clickRate: rate,
			worth: z.number().nonnegative(),
			missed: z.number().nonnegative(),
			valued: count,
			notValued: count,
			estimated: count,
		})
		.nullable(),
});

export type ReportSnapshot = z.infer<typeof reportSnapshotSchema>;

export interface RunCount {
	runs: number;
	mentions: number;
}

export function rateOf({ runs, mentions }: RunCount): number | null {
	return runs > 0 ? mentions / runs : null;
}

export function periodDays(from: string, to: string): number {
	return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
}

/** The equally long stretch that ends the day before. */
export function previousPeriod(from: string, to: string): { from: string; to: string } {
	return { from: shiftDateStr(from, { days: -periodDays(from, to) }), to: shiftDateStr(from, { days: -1 }) };
}

/** Even steps over the period, each the plain share of its own answers; null where nothing was asked. */
export function trendSteps(
	daily: (RunCount & { date: string })[],
	from: string,
	to: string,
): NonNullable<ReportSnapshot["trend"]> {
	const days = periodDays(from, to);
	const size = Math.ceil(days / MAX_TREND_POINTS);
	const steps: NonNullable<ReportSnapshot["trend"]> = [];
	for (let start = from; start <= to; start = shiftDateStr(start, { days: size })) {
		const last = shiftDateStr(start, { days: size - 1 });
		const end = last > to ? to : last;
		const inside = daily.filter((row) => row.date >= start && row.date <= end);
		const sum = inside.reduce((s, row) => ({ runs: s.runs + row.runs, mentions: s.mentions + row.mentions }), {
			runs: 0,
			mentions: 0,
		});
		steps.push({ from: start, to: end, runs: sum.runs, rate: rateOf(sum) });
	}
	return steps;
}

export function rivalRows(
	brand: string,
	headline: RunCount,
	rivals: { name: string; mentions: number }[],
): NonNullable<ReportSnapshot["rivals"]> {
	if (headline.runs === 0) return [];
	const others = rivals
		.map((rival) => ({ name: rival.name, isBrand: false, rate: Math.min(1, rival.mentions / headline.runs) }))
		.sort((a, b) => b.rate - a.rate || a.name.localeCompare(b.name))
		.slice(0, MAX_RIVALS);
	return [{ name: brand, isBrand: true, rate: headline.mentions / headline.runs }, ...others].sort(
		(a, b) => b.rate - a.rate || Number(b.isBrand) - Number(a.isBrand),
	);
}

export interface QuestionInput extends RunCount {
	text: string;
	/** Already names the brand, so an answer naming it back says nothing. */
	branded: boolean;
	rival: { name: string; mentions: number } | null;
}

/** Best and weakest never share a question, so a short list splits rather than repeating itself. */
export function questionSides(questions: QuestionInput[]): NonNullable<ReportSnapshot["questions"]> {
	const ranked = questions
		.filter((question) => !question.branded && question.runs >= MIN_ANSWERS)
		.map(({ text, runs, mentions, rival }) => ({
			text,
			runs,
			rate: mentions / runs,
			rival: rival && rival.mentions > 0 ? { name: rival.name, rate: Math.min(1, rival.mentions / runs) } : null,
		}))
		.sort((a, b) => b.rate - a.rate || b.runs - a.runs || a.text.localeCompare(b.text));
	const best = ranked
		.filter((question) => question.rate > 0)
		.slice(0, Math.min(QUESTIONS_PER_SIDE, Math.ceil(ranked.length / 2)));
	const weakest = ranked
		.slice(best.length)
		.filter((question) => question.rate < 1)
		.reverse()
		.slice(0, QUESTIONS_PER_SIDE);
	return { best, weakest };
}

/** Null when there are too few answers to say. */
export function measuredOrNull(value: {
	rate: number | null;
	runs: number | null;
}): { rate: number; runs: number } | null {
	if (value.rate === null || value.runs === null || value.runs < MIN_ANSWERS) return null;
	return { rate: Math.min(1, Math.max(0, value.rate)), runs: value.runs };
}

/** Whole points, so the sentence and the two figures beside it always agree. */
export function pointChange(now: number, before: number): number {
	return Math.round(now * 100) - Math.round(before * 100);
}
