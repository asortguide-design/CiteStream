export interface AnswerCount {
	/** Answers to the linked prompts. */
	runs: number;
	/** Of those, the ones naming the brand. */
	mentioned: number;
}

export interface Baseline {
	rate: number | null;
	runs: number | null;
}

export const BASELINE_DAYS = 30;

/** Below this a couple of answers either way would move the rate by several points. */
export const MIN_ANSWERS = 30;

export type Lift =
	| { kind: "no-prompts" }
	| { kind: "no-baseline"; since: number | null; answers: number }
	| { kind: "too-early"; before: number; answers: number; needed: number }
	| {
			kind: "measured";
			before: number;
			since: number;
			answers: number;
			baselineAnswers: number;
			/** "level" when the difference is no bigger than answers vary by chance. */
			direction: "up" | "down" | "level";
	  };

export function rateOf(count: AnswerCount): number | null {
	return count.runs > 0 ? count.mentioned / count.runs : null;
}

/** z for 95% confidence. */
const CONFIDENCE = 1.96;

/** A two-proportion z-test. */
function isBeyondChance(before: AnswerCount, since: AnswerCount): boolean {
	const pooled = (before.mentioned + since.mentioned) / (before.runs + since.runs);
	const error = Math.sqrt(pooled * (1 - pooled) * (1 / before.runs + 1 / since.runs));
	if (error === 0) return false;
	return Math.abs(since.mentioned / since.runs - before.mentioned / before.runs) / error >= CONFIDENCE;
}

export function measureLift(promptCount: number, baseline: Baseline, since: AnswerCount): Lift {
	if (promptCount === 0) return { kind: "no-prompts" };
	const { rate, runs } = baseline;
	const sinceRate = rateOf(since);
	if (rate === null || runs === null || runs < MIN_ANSWERS) {
		return { kind: "no-baseline", since: since.runs < MIN_ANSWERS ? null : sinceRate, answers: since.runs };
	}
	if (sinceRate === null || since.runs < MIN_ANSWERS) {
		return { kind: "too-early", before: rate, answers: since.runs, needed: MIN_ANSWERS };
	}
	const beyondChance = isBeyondChance({ runs, mentioned: rate * runs }, since);
	return {
		kind: "measured",
		before: rate,
		since: sinceRate,
		answers: since.runs,
		baselineAnswers: runs,
		direction: beyondChance ? (sinceRate > rate ? "up" : "down") : "level",
	};
}
