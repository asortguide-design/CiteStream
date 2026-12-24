import { z } from "zod";

export const MAX_PERSONAS = 12;
export const MAX_PERSONA_QUESTIONS = 20;
export const MAX_WORDING = 500;
/** On every persona-worded prompt, so they can be filtered out of the tag list anywhere. */
export const PERSONA_TAG = "persona";
/** Fewer answers than this and one more either way would swing the share by several points. */
export const MIN_ANSWERS_TO_COMPARE = 12;

export const personaSchema = z.object({
	name: z.string().trim().min(1).max(60),
	role: z.string().trim().min(1).max(120),
	priorities: z.array(z.string().trim().min(1).max(80)).min(1).max(6),
});
export type PersonaDraft = z.infer<typeof personaSchema>;

/** Tag filters travel as a comma-separated list, so a comma can't be part of one. */
export function personaTags(name: string): string[] {
	return [
		PERSONA_TAG,
		`${PERSONA_TAG}: ${name
			.replace(/[,\s]+/g, " ")
			.trim()
			.toLowerCase()}`,
	];
}

const lowerFirst = (text: string) => (/^\p{Lu}\p{Ll}/u.test(text) ? text[0].toLowerCase() + text.slice(1) : text);

/** Used when the AI writer can't be reached, and for any question it gets wrong. */
export function plainWording(persona: Pick<PersonaDraft, "role" | "priorities">, question: string): string {
	const role = lowerFirst(persona.role.trim().replace(/^(an?|the)\s+/i, ""));
	const article = /^[aeiou]/i.test(role) ? "an" : "a";
	const priorities = new Intl.ListFormat("en", { type: "conjunction" }).format(persona.priorities.map(lowerFirst));
	return `I'm ${article} ${role} and care about ${priorities}. ${question.trim()}`.slice(0, MAX_WORDING);
}

export const wordingsSchema = z.object({
	wordings: z
		.array(
			z.object({
				question: z.string().describe("The question's id, exactly as given, e.g. Q2."),
				text: z.string().describe("The question as this person would type it to an AI assistant."),
			}),
		)
		.describe("One entry per question, in the order given."),
});

/** A wording that names the brand when the question didn't would bring the brand up by itself, so it's refused. */
export function acceptWordings(
	raw: z.infer<typeof wordingsSchema> | null,
	questions: string[],
	persona: Pick<PersonaDraft, "role" | "priorities">,
	brandNames: string[],
): { text: string; written: boolean }[] {
	const byIndex = new Map<number, string>();
	for (const item of raw?.wordings ?? []) {
		const index = Number(item.question.trim().match(/^Q(\d{1,3})$/i)?.[1]) - 1;
		const text = item.text.replace(/\s+/g, " ").trim();
		if (questions[index] !== undefined && text && text.length <= MAX_WORDING) byIndex.set(index, text);
	}
	const names = brandNames.map((name) => name.trim().toLowerCase()).filter(Boolean);
	return questions.map((question, index) => {
		const text = byIndex.get(index);
		const leaks = names.some((name) => text?.toLowerCase().includes(name) && !question.toLowerCase().includes(name));
		if (!text || leaks) return { text: plainWording(persona, question), written: false };
		return { text, written: true };
	});
}

export interface PromptStats {
	prompt_id: string;
	runs: number;
	brand_mentioned_runs: number;
	position_sum: number;
	positioned_runs: number;
}

export interface RivalRuns {
	prompt_id: string;
	competitor: string;
	runs: number;
}

export interface Standing {
	answers: number;
	/** Share of answers naming the brand; null without answers. */
	visibility: number | null;
	position: number | null;
	leader: { name: string; visibility: number } | null;
}

/** The brand and its strongest rival over every answer to `promptIds`. */
export function standingOf(promptIds: string[], stats: PromptStats[], rivals: RivalRuns[]): Standing {
	const wanted = new Set(promptIds);
	const own = stats.filter((row) => wanted.has(row.prompt_id));
	const sum = (pick: (row: PromptStats) => number) => own.reduce((total, row) => total + pick(row), 0);
	const answers = sum((row) => row.runs);
	const positioned = sum((row) => row.positioned_runs);

	const byName = new Map<string, number>();
	for (const row of rivals) {
		if (wanted.has(row.prompt_id)) byName.set(row.competitor, (byName.get(row.competitor) ?? 0) + row.runs);
	}
	const [top] = [...byName].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

	return {
		answers,
		visibility: answers > 0 ? sum((row) => row.brand_mentioned_runs) / answers : null,
		position: positioned > 0 ? Math.round((sum((row) => row.position_sum) / positioned) * 10) / 10 : null,
		leader: top && answers > 0 ? { name: top[0], visibility: Math.min(1, top[1] / answers) } : null,
	};
}

/** Points of visibility a persona gains or loses, or null when either side has too few answers to say. */
export function visibilityGap(persona: Standing, plain: Standing): number | null {
	if (persona.answers < MIN_ANSWERS_TO_COMPARE || plain.answers < MIN_ANSWERS_TO_COMPARE) return null;
	return Math.round(((persona.visibility ?? 0) - (plain.visibility ?? 0)) * 100);
}
