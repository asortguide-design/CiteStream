import { describe, expect, it } from "vitest";
import {
	measuredOrNull,
	pointChange,
	previousPeriod,
	questionSides,
	reportSnapshotSchema,
	rivalRows,
	trendSteps,
} from "@/lib/report-snapshot";

describe("previousPeriod", () => {
	it("is just as long and ends the day before", () => {
		expect(previousPeriod("2026-03-01", "2026-03-30")).toEqual({ from: "2026-01-30", to: "2026-02-28" });
		expect(previousPeriod("2026-03-05", "2026-03-05")).toEqual({ from: "2026-03-04", to: "2026-03-04" });
	});
});

describe("trendSteps", () => {
	it("goes day by day for a short period and leaves a gap where nothing was asked", () => {
		const steps = trendSteps([{ date: "2026-03-01", runs: 4, mentions: 1 }], "2026-03-01", "2026-03-02");
		expect(steps).toEqual([
			{ from: "2026-03-01", to: "2026-03-01", runs: 4, rate: 0.25 },
			{ from: "2026-03-02", to: "2026-03-02", runs: 0, rate: null },
		]);
	});

	it("groups a long period without losing a day or running past its end", () => {
		const daily = Array.from({ length: 31 }, (_, i) => ({
			date: `2026-03-${String(i + 1).padStart(2, "0")}`,
			runs: 1,
			mentions: 1,
		}));
		const steps = trendSteps(daily, "2026-03-01", "2026-03-31");
		expect(steps.length).toBeLessThanOrEqual(14);
		expect(steps.reduce((sum, step) => sum + step.runs, 0)).toBe(31);
		expect(steps.at(-1)?.to).toBe("2026-03-31");
	});
});

describe("rivalRows", () => {
	it("ranks the brand among its rivals and wins ties for it", () => {
		const rows = rivalRows("Tarang", { runs: 10, mentions: 5 }, [
			{ name: "Low", mentions: 1 },
			{ name: "Level", mentions: 5 },
			{ name: "Top", mentions: 9 },
		]);
		expect(rows.map((row) => row.name)).toEqual(["Top", "Tarang", "Level", "Low"]);
	});

	it("has nothing to compare without answers", () => {
		expect(rivalRows("Tarang", { runs: 0, mentions: 0 }, [{ name: "A", mentions: 0 }])).toEqual([]);
	});
});

describe("questionSides", () => {
	const question = (text: string, mentions: number, over = {}) => ({
		text,
		runs: 10,
		mentions,
		branded: false,
		rival: null,
		...over,
	});

	it("leaves out questions that name the brand and ones with too few answers", () => {
		const sides = questionSides([
			question("tarang warranty", 10, { branded: true }),
			question("rarely asked", 1, { runs: 2 }),
			question("good", 8),
			question("bad", 0, { rival: { name: "Boltline", mentions: 6 } }),
		]);
		expect(sides.best.map((q) => q.text)).toEqual(["good"]);
		expect(sides.weakest).toEqual([{ text: "bad", rate: 0, runs: 10, rival: { name: "Boltline", rate: 0.6 } }]);
	});

	it("never lists one question on both sides", () => {
		const sides = questionSides([5, 4, 3].map((n) => question(`q${n}`, n)));
		expect(sides.best.map((q) => q.text)).toEqual(["q5", "q4"]);
		expect(sides.weakest.map((q) => q.text)).toEqual(["q3"]);
	});
});

it("won't put a before and after beside each other on a handful of answers", () => {
	expect(measuredOrNull({ rate: 1, runs: 2 })).toBeNull();
	expect(measuredOrNull({ rate: null, runs: 50 })).toBeNull();
	expect(measuredOrNull({ rate: 0.5, runs: 8 })).toEqual({ rate: 0.5, runs: 8 });
});

it("states a change that matches the rounded figures next to it", () => {
	expect(pointChange(0.445, 0.404)).toBe(Math.round(44.5) - 40);
});

it("drops anything a stored snapshot holds beyond the schema", () => {
	const parsed = reportSnapshotSchema.parse({
		version: 1,
		brand: "Tarang",
		brandId: "secret-id",
		title: "March",
		note: "",
		from: "2026-03-01",
		to: "2026-03-31",
		made: "2026-04-01",
		headline: { runs: 1, mentions: 1, questions: 1, previous: null, promptIds: ["x"] },
		trend: null,
		rivals: null,
		assistants: null,
		questions: { best: [{ text: "q", rate: 1, runs: 5, rival: null, promptId: "x" }], weakest: [] },
		sources: null,
		actions: [{ title: "a", finished: "2026-03-02", before: null, after: null, assigneeEmail: "a@b.c" }],
		value: null,
	});
	expect(JSON.stringify(parsed)).not.toMatch(/secret-id|promptId|a@b\.c/);
});
