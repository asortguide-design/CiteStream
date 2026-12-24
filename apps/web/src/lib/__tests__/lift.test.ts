import { describe, expect, it } from "vitest";
import { MIN_ANSWERS, measureLift } from "@/lib/lift";

describe("measureLift", () => {
	it("reports a rise that is bigger than chance", () => {
		expect(measureLift(1, { rate: 0.14, runs: 200 }, { runs: 100, mentioned: 31 })).toEqual({
			kind: "measured",
			before: 0.14,
			since: 0.31,
			answers: 100,
			baselineAnswers: 200,
			direction: "up",
		});
	});

	it("reports a drop as plainly as a rise", () => {
		expect(measureLift(1, { rate: 0.6, runs: 100 }, { runs: 100, mentioned: 30 })).toMatchObject({ direction: "down" });
	});

	it("doesn't call a difference that chance alone would explain", () => {
		expect(measureLift(1, { rate: 0.5, runs: 40 }, { runs: 40, mentioned: 23 })).toMatchObject({ direction: "level" });
	});

	it("handles rates of none and all, where there is no variance", () => {
		expect(measureLift(1, { rate: 0, runs: 50 }, { runs: 50, mentioned: 0 })).toMatchObject({ direction: "level" });
		expect(measureLift(1, { rate: 0, runs: 50 }, { runs: 50, mentioned: 50 })).toMatchObject({ direction: "up" });
	});

	it("says it's too early until there are enough answers, even for a big change", () => {
		const before = { rate: 0.1, runs: 100 };
		expect(measureLift(1, before, { runs: MIN_ANSWERS - 1, mentioned: MIN_ANSWERS - 1 })).toMatchObject({
			kind: "too-early",
			answers: MIN_ANSWERS - 1,
		});
		expect(measureLift(1, before, { runs: 0, mentioned: 0 })).toMatchObject({ kind: "too-early", answers: 0 });
		expect(measureLift(1, before, { runs: MIN_ANSWERS, mentioned: MIN_ANSWERS }).kind).toBe("measured");
	});

	it("doesn't compare against a baseline with too few answers", () => {
		expect(measureLift(1, { rate: 1, runs: 2 }, { runs: 60, mentioned: 30 })).toEqual({
			kind: "no-baseline",
			since: 0.5,
			answers: 60,
		});
		expect(measureLift(1, { rate: null, runs: 0 }, { runs: 3, mentioned: 3 })).toMatchObject({ since: null });
	});

	it("has nothing to measure without linked prompts", () => {
		expect(measureLift(0, { rate: null, runs: null }, { runs: 0, mentioned: 0 })).toEqual({ kind: "no-prompts" });
	});
});
