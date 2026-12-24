/**
 * The free AI Check: what goes in, what comes out, and the small sums made from it.
 * This file is safe to import in the browser; it touches no database and no keys.
 */
import { z } from "zod";

export const QUESTIONS_PER_CHECK = 5;

/** What one AI answer said. */
const answerSchema = z.object({
	question: z.string(),
	brandNamed: z.boolean(),
	rivalNamed: z.boolean(),
	/** Every company the answer offered, in its own order. */
	named: z.array(z.string()),
	/** Sites the answer linked to. */
	sources: z.array(z.string()),
});

export const checkResultSchema = z.object({
	version: z.literal(1),
	brand: z.string(),
	website: z.string(),
	/** What the business sells, e.g. "skin clinic". */
	category: z.string(),
	city: z.string().nullable(),
	/** Null when no rival was given and the answers named nobody else. */
	rival: z.string().nullable(),
	/** The visitor chose this rival, rather than us picking the most named one. */
	rivalChosen: z.boolean(),
	/** Which assistant was asked, e.g. "chatgpt". */
	model: z.string(),
	answers: z.array(answerSchema).min(1),
});

export type CheckAnswer = z.infer<typeof answerSchema>;
export type CheckResult = z.infer<typeof checkResultSchema>;

export type CheckOutcome = "ahead" | "behind" | "level" | "neither" | "alone";

/**
 * We count answers and never show a rank. AI reshuffles its list nearly every time it is
 * asked, so "3rd place" would be luck, while "named in 4 of 5 answers" means something.
 */
export function checkScore(result: Pick<CheckResult, "answers" | "rival">) {
	const brand = result.answers.filter((answer) => answer.brandNamed).length;
	const rival = result.answers.filter((answer) => answer.rivalNamed).length;
	const outcome: CheckOutcome =
		brand === 0 && rival === 0
			? "neither"
			: result.rival === null
				? "alone"
				: brand === rival
					? "level"
					: brand > rival
						? "ahead"
						: "behind";
	return { brand, rival, total: result.answers.length, outcome };
}

/** How many answers each entry appears in, most first. */
export function tally(lists: string[][], limit: number): { name: string; count: number }[] {
	const counts = new Map<string, { name: string; count: number }>();
	for (const list of lists) {
		for (const name of new Map(list.map((entry) => [entry.toLowerCase(), entry])).values()) {
			const entry = counts.get(name.toLowerCase()) ?? { name, count: 0 };
			entry.count++;
			counts.set(name.toLowerCase(), entry);
		}
	}
	return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit);
}
