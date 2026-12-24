import { z } from "zod";

export const ANSWERS_PER_CALL = 8;
export const MAX_CALLS_PER_CHECK = 5;
export const FACT_CHECK_DAYS = 30;
/** Long enough for nearly every answer, short enough that one can't fill a call by itself. */
export const MAX_ANSWER_CHARS = 12_000;
const MAX_CHARS_PER_CALL = 48_000;
const MIN_CLAIM_CHARS = 8;

export const FINDING_STATUSES = ["open", "confirmed", "dismissed"] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];

const IGNORED = /[*_`#~\u200b]/;
const QUOTES: Record<string, string> = { "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u00a0": " " };

/** `text` without markdown marks or repeated spaces, and where each kept character came from. */
function flatten(text: string): { flat: string; from: number[] } {
	let flat = "";
	const from: number[] = [];
	for (let index = 0; index < text.length; index++) {
		const char = QUOTES[text[index]] ?? text[index];
		if (IGNORED.test(char)) continue;
		const space = /\s/.test(char);
		if (space && (flat === "" || flat.endsWith(" "))) continue;
		const lower = char.toLowerCase();
		flat += space ? " " : lower.length === 1 ? lower : char;
		from.push(index);
	}
	return { flat, from };
}

/**
 * Where `claim` stands in `text`, ignoring case, spacing and markdown. Null when the
 * answer doesn't say it, which is how a claim the model made up gets caught.
 */
export function locateClaim(text: string, claim: string): { start: number; end: number } | null {
	const needle = flatten(claim).flat.trim();
	if (needle.length < MIN_CLAIM_CHARS) return null;
	const { flat, from } = flatten(text);
	const at = flat.indexOf(needle);
	if (at === -1) return null;
	return { start: from[at], end: from[at + needle.length - 1] + 1 };
}

const plain = (text: string) => text.replace(/[*_`#]+/g, "");

export interface ClaimContext {
	before: string;
	claim: string;
	after: string;
}

/** The claim with some of the answer on each side, cut at a word. */
export function claimContext(text: string, claim: string, reach = 160): ClaimContext {
	const range = locateClaim(text, claim);
	if (!range) return { before: "", claim: plain(claim), after: "" };
	const from = Math.max(0, range.start - reach);
	const to = Math.min(text.length, range.end + reach);
	const before = text.slice(from, range.start);
	const after = text.slice(range.end, to);
	return {
		before: plain(from > 0 ? `… ${before.replace(/^\S*\s/, "")}` : before),
		claim: plain(text.slice(range.start, range.end)),
		after: plain(to < text.length ? `${after.replace(/\s\S*$/, "")} …` : after),
	};
}

/** Two answers making the same claim in the same words share a key. */
export function claimKey(claim: string): string {
	return flatten(claim)
		.flat.replace(/[^\p{L}\p{N}%]+/gu, " ")
		.trim();
}

export interface AnswerToCheck {
	runId: string;
	text: string;
}

/** Splits answers into calls, never more than one check may spend. */
export function planCalls<T extends AnswerToCheck>(answers: T[]): T[][] {
	const calls: T[][] = [];
	let chars = 0;
	for (const answer of answers) {
		const size = Math.min(answer.text.length, MAX_ANSWER_CHARS);
		const current = calls.at(-1);
		if (current && current.length < ANSWERS_PER_CALL && chars + size <= MAX_CHARS_PER_CALL) {
			current.push(answer);
			chars += size;
		} else {
			if (calls.length === MAX_CALLS_PER_CHECK) break;
			calls.push([answer]);
			chars = size;
		}
	}
	return calls;
}

/** What the next check would spend at most, before the answers are read. */
export function estimateCalls(remaining: number): { answers: number; calls: number } {
	const answers = Math.min(remaining, ANSWERS_PER_CALL * MAX_CALLS_PER_CHECK);
	return { answers, calls: Math.ceil(answers / ANSWERS_PER_CALL) };
}

export const conflictsSchema = z.object({
	conflicts: z
		.array(
			z.object({
				answer: z.string().describe("The answer's id, exactly as given, e.g. A3."),
				fact: z.string().describe("The contradicted fact's id, exactly as given, e.g. F2."),
				claim: z
					.string()
					.describe(
						"The shortest full sentence or phrase in the answer that contradicts the fact, copied word for word.",
					),
				explanation: z
					.string()
					.describe("One plain sentence on how the claim differs from the fact, for a reader who isn't technical."),
			}),
		)
		.describe("Only real contradictions. Empty when there are none."),
});
export type RawConflicts = z.infer<typeof conflictsSchema>;

export interface Conflict {
	runId: string;
	factId: string;
	claim: string;
	explanation: string;
}

const refIndex = (ref: string, letter: string) => {
	const match = ref.trim().match(/^([AF])(\d{1,4})$/i);
	return match?.[1].toUpperCase() === letter ? Number(match[2]) - 1 : -1;
};

/** Keeps what the model can be held to: an answer and a fact it was given, and words the answer contains. */
export function acceptConflicts(raw: RawConflicts, answers: AnswerToCheck[], factIds: string[]): Conflict[] {
	const accepted = new Map<string, Conflict>();
	for (const item of raw.conflicts) {
		const answer = answers[refIndex(item.answer, "A")];
		const factId = factIds[refIndex(item.fact, "F")];
		const explanation = item.explanation.trim().slice(0, 600);
		const range = answer && locateClaim(answer.text.slice(0, MAX_ANSWER_CHARS), item.claim);
		if (!answer || !factId || !range || !explanation) continue;
		const key = `${answer.runId} ${factId}`;
		if (accepted.has(key)) continue;
		accepted.set(key, { runId: answer.runId, factId, claim: answer.text.slice(range.start, range.end), explanation });
	}
	return [...accepted.values()];
}

export interface FindingRow {
	id: string;
	factId: string;
	claim: string;
	status: FindingStatus;
	/** ISO instant of the answer. */
	answeredAt: string;
	model: string;
	promptId: string;
}

export interface FindingGroup<T extends FindingRow> {
	key: string;
	status: FindingStatus;
	/** Newest first. */
	findings: T[];
	models: string[];
	promptIds: string[];
}

/** One entry per claim against a fact, most repeated first. */
export function groupFindings<T extends FindingRow>(findings: T[]): FindingGroup<T>[] {
	const groups = new Map<string, T[]>();
	for (const finding of findings) {
		const key = `${finding.factId}:${claimKey(finding.claim)}`;
		groups.set(key, [...(groups.get(key) ?? []), finding]);
	}
	return [...groups]
		.map(([key, members]) => {
			const sorted = members.sort((a, b) => b.answeredAt.localeCompare(a.answeredAt));
			return {
				key,
				status: sorted.some((finding) => finding.status === "open") ? ("open" as const) : sorted[0].status,
				findings: sorted,
				models: [...new Set(sorted.map((finding) => finding.model))],
				promptIds: [...new Set(sorted.map((finding) => finding.promptId))],
			};
		})
		.sort(
			(a, b) =>
				b.findings.length - a.findings.length || b.findings[0].answeredAt.localeCompare(a.findings[0].answeredAt),
		);
}
