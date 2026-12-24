import { describe, expect, it, vi } from "vitest";

vi.mock("./db/db", () => ({ db: {} }));

import { describeSignal, type QuestionCounts, type QuestionPeriods, readSignal } from "./signals";

const counts = (answers: number, brand: number, globex = 0): QuestionCounts => ({
	answers,
	brand,
	rivals: globex > 0 ? { Globex: globex } : {},
});
const periods = (before: QuestionCounts, after: QuestionCounts): QuestionPeriods => ({
	promptId: "p1",
	question: "best kettle",
	days: 7,
	before,
	after,
});

describe("readSignal", () => {
	it("reports the rival that passed the brand", () => {
		const signal = readSignal(periods(counts(20, 14, 4), counts(20, 6, 15)));
		expect(signal).toMatchObject({ kind: "overtaken", rival: { name: "Globex", before: 0.2, after: 0.75 } });
		expect(describeSignal(signal as NonNullable<typeof signal>)).toEqual({
			title: "Globex passed you on “best kettle”",
			detail:
				"In the last 7 days, AI answers to this question named Globex 75% of the time and you 30%. It was 20% and 70% in the 7 days before.",
		});
	});

	it("reports a fall when no rival took the lead", () => {
		expect(readSignal(periods(counts(20, 16), counts(20, 5)))).toMatchObject({ kind: "dropped", rival: null });
	});

	it.each([
		["the rival was ahead already", counts(20, 4, 12), counts(20, 4, 19)],
		["the lead changed by no more than chance", counts(20, 10, 9), counts(20, 8, 11)],
		["there are too few answers", counts(9, 9), counts(9, 0, 9)],
		["the brand was never named", counts(20, 0), counts(20, 0, 15)],
		["things got better", counts(20, 5, 15), counts(20, 16, 4)],
	])("stays quiet when %s", (_, before, after) => {
		expect(readSignal(periods(before, after))).toBeNull();
	});
});
