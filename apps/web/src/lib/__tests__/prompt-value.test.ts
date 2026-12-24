import { describe, expect, it } from "vitest";
import {
	changedValues,
	parseSearches,
	parseVisitValue,
	promptWorth,
	readValuesCsv,
	type ValueRow,
	valuesToCsv,
	valueTable,
} from "@/lib/prompt-value";

const row = (over: Partial<ValueRow> & { promptId: string }): ValueRow => ({
	question: over.promptId,
	inputs: null,
	mentionRate: null,
	runs: 0,
	...over,
});

describe("promptWorth", () => {
	it("multiplies searches, mention rate, click rate and value per visit", () => {
		const worth = promptWorth({ monthlySearches: 1000, valuePerVisit: 20 }, 0.25, 0.05);
		expect(worth?.worth).toBeCloseTo(250);
		expect(worth?.missed).toBeCloseTo(750);
	});

	it("has no answer without inputs or without a mention rate", () => {
		expect(promptWorth(null, 0.5, 0.05)).toBeNull();
		expect(promptWorth({ monthlySearches: 10, valuePerVisit: 1 }, null, 0.05)).toBeNull();
	});

	it("values a question the brand is never named in at nothing, all of it missed", () => {
		expect(promptWorth({ monthlySearches: 100, valuePerVisit: 2 }, 0, 0.1)).toEqual({ worth: 0, missed: 20 });
	});
});

describe("valueTable", () => {
	const table = valueTable(
		[
			row({ promptId: "none" }),
			row({ promptId: "no-answers", inputs: { monthlySearches: 9, valuePerVisit: 9, source: "manual" } }),
			row({
				promptId: "small",
				mentionRate: 0.5,
				runs: 9,
				inputs: { monthlySearches: 100, valuePerVisit: 1, source: "estimate" },
			}),
			row({
				promptId: "big",
				mentionRate: 0.1,
				inputs: { monthlySearches: 100, valuePerVisit: 10, source: "manual" },
			}),
			row({ promptId: "zero", mentionRate: 1, inputs: { monthlySearches: 50, valuePerVisit: 1, source: "manual" } }),
		],
		0.1,
	);

	it("puts the most left on the table first and the unvalued last", () => {
		expect(table.rows.map((r) => r.promptId)).toEqual(["big", "small", "zero", "no-answers", "none"]);
	});

	it("counts unvalued questions rather than adding them as zero", () => {
		expect(table.totals).toMatchObject({ valued: 3, notValued: 2, estimated: 1 });
		expect(table.totals.worth).toBeCloseTo(10 + 5 + 5);
		expect(table.totals.missed).toBeCloseTo(90 + 5);
	});
});

describe("reading amounts", () => {
	it.each([
		["1200", 1200],
		["1,200", 1200],
		["1,20,000", 120000],
		["₹ 45.50", 45.5],
		["AED 3", 3],
		["0", 0],
	])("reads %s", (raw, value) => {
		expect(parseVisitValue(raw)).toBe(value);
	});

	it.each(["", "-5", "abc", "1.2.3", "12%", "1e9", "Infinity", "1,2"])("refuses %j", (raw) => {
		expect(parseVisitValue(raw)).toBeNull();
	});

	it("wants whole searches", () => {
		expect(parseSearches("12.5")).toBeNull();
		expect(parseSearches("99999999999")).toBeNull();
	});
});

describe("values CSV", () => {
	const prompts = [
		{ id: "p1", question: "best earbuds, under 3000" },
		{ id: "p2", question: "=weird" },
		{ id: "p3", question: "Best Indian audio brands" },
		{ id: "p4", question: "best indian  audio brands" },
	];

	it("imports its own export unchanged", () => {
		const rows = prompts.map((p, i) =>
			row({
				promptId: p.id,
				question: p.question,
				inputs: i === 3 ? null : { monthlySearches: 100 * i, valuePerVisit: 1.5, source: "manual" },
			}),
		);
		const read = readValuesCsv(valuesToCsv(rows), prompts);
		expect(read.errors).toEqual([]);
		expect(read.blank).toBe(1);
		expect(read.values).toEqual([
			{ promptId: "p1", monthlySearches: 0, valuePerVisit: 1.5 },
			{ promptId: "p2", monthlySearches: 100, valuePerVisit: 1.5 },
			{ promptId: "p3", monthlySearches: 200, valuePerVisit: 1.5 },
		]);
	});

	it("reports each bad row by its line in the file, and keeps the good ones", () => {
		const read = readValuesCsv(
			[
				"Question;Monthly Searches;Value per Visit",
				'"best earbuds, under 3000";1200;40',
				"not tracked;1;1",
				"Best Indian audio brands;1;1",
				"=weird;many;1",
				"=weird;1;-4",
				'"BEST earbuds, under 3000";5;5',
			].join("\n"),
			prompts,
		);
		expect(read.values).toEqual([{ promptId: "p1", monthlySearches: 1200, valuePerVisit: 40 }]);
		expect(read.errors.map((e) => [e.line, e.problem])).toEqual([
			[3, "unknown_question"],
			[4, "ambiguous_question"],
			[5, "bad_searches"],
			[6, "bad_value"],
			[7, "repeated"],
		]);
	});

	it("never matches an id that isn't one of the brand's questions", () => {
		const read = readValuesCsv("prompt_id,monthly_searches,value_per_visit\nsomeone-elses,1,1", prompts);
		expect(read.values).toEqual([]);
		expect(read.errors[0].problem).toBe("unknown_question");
	});

	it("says when the file can't be read at all", () => {
		expect(readValuesCsv("", prompts).fileProblem).toBe("empty");
		expect(readValuesCsv("a,b\n1,2", prompts).fileProblem).toBe("missing_columns");
	});
});

it("leaves rows that already match out of an import, so an untouched AI estimate stays one", () => {
	const rows = [
		{
			promptId: "a",
			question: "A",
			mentionRate: 0.5,
			runs: 9,
			inputs: { monthlySearches: 10, valuePerVisit: 2, source: "estimate" as const },
		},
		{ promptId: "b", question: "B", mentionRate: 0.5, runs: 9, inputs: null },
	];
	const same = { promptId: "a", monthlySearches: 10, valuePerVisit: 2 };
	const fresh = { promptId: "b", monthlySearches: 10, valuePerVisit: 2 };
	expect(changedValues([same, fresh], rows)).toEqual([fresh]);
	expect(changedValues([{ ...same, valuePerVisit: 3 }], rows)).toHaveLength(1);
});
