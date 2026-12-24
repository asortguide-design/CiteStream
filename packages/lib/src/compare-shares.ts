/** Deciding whether two samples of AI answers really differ, or only by chance. */

/** Answers each side needs before they're compared. */
export const MIN_ANSWERS = 10;
/** 95% confidence that the two differ. */
const MIN_Z = 1.96;

export interface Sample {
	n: number;
	mean: number;
	/** Of one answer. */
	variance: number;
}

export const share = (hits: number, n: number): Sample => {
	const mean = n > 0 ? hits / n : 0;
	return { n, mean, variance: mean * (1 - mean) };
};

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
