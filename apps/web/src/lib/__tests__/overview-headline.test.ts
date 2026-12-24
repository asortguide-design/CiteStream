import { describe, expect, it } from "vitest";
import type { Landscape } from "@/lib/landscape";
import { overviewHeadline, rivalAhead } from "@/lib/overview-headline";
import type { PerPromptRunStats } from "@/lib/rollup-read";
import { NO_ASSESSMENTS } from "@/lib/sentiment";

const stat = (prompt_id: string, runs: number, brand_mentioned_runs: number): PerPromptRunStats => ({
	...NO_ASSESSMENTS,
	prompt_id,
	runs,
	brand_mentioned_runs,
	competitor_runs: 0,
	competitor_mentions: 0,
	run_days: 1,
	last_run_at: null,
	last_run_date: null,
});
const named = (prompt_id: string, competitor: string, runs: number, date = "2026-01-01") => ({
	prompt_id,
	competitor,
	runs,
	date,
});

describe("rivalAhead", () => {
	it("picks the rival ahead on the most questions, adding up its days", () => {
		const stats = [stat("a", 10, 4), stat("b", 10, 4), stat("c", 10, 9)];
		const competitors = [
			named("a", "Sonaq", 3),
			named("a", "Sonaq", 3, "2026-01-02"),
			named("b", "Sonaq", 5),
			named("c", "Boltline", 10),
		];
		expect(rivalAhead(stats, competitors)).toEqual({ name: "Sonaq", questions: 2 });
	});

	it("doesn't count level questions, or ones with only a few answers", () => {
		expect(
			rivalAhead([stat("a", 10, 5), stat("b", 4, 0)], [named("a", "Sonaq", 5), named("b", "Sonaq", 4)]),
		).toBeNull();
	});

	it("breaks a tie by the rival named more often overall", () => {
		const stats = [stat("a", 10, 1), stat("b", 10, 8)];
		const competitors = [named("a", "Boltline", 3), named("a", "Sonaq", 3), named("b", "Sonaq", 7)];
		expect(rivalAhead(stats, competitors)).toEqual({ name: "Sonaq", questions: 1 });
	});
});

describe("overviewHeadline", () => {
	const company = (name: string, isBrand: boolean) => ({ name, isBrand }) as Landscape["companies"][number];
	const landscape = (...rivals: string[]): Landscape => ({
		dates: Array.from({ length: 31 }, (_, day) => `day ${day}`),
		models: [],
		companies: [company("Tarang", true), ...rivals.map((name) => company(name, false))],
	});
	const headline = (value: number | null, change: number | null, totalRuns = 500, rivals = ["Sonaq"]) =>
		overviewHeadline({
			totalRuns,
			cards: { visibility: { value, change } },
			landscape: landscape(...rivals),
			rivalAhead: null,
		});

	it("rounds the share and the move, and says which way it went", () => {
		expect(headline(0.524, 0.071)).toMatchObject({ brand: "Tarang", percent: 52, trend: "up", points: 7, days: 30 });
		expect(headline(0.5, -0.03)).toMatchObject({ trend: "down", points: 3 });
	});

	it("calls a move that rounds to nothing level, and leaves an unknown one unsaid", () => {
		expect(headline(0.5, -0.004)).toMatchObject({ trend: "level", points: 0 });
		expect(headline(0.5, null)).toMatchObject({ trend: null });
	});

	it("has no share to state without answers", () => {
		expect(headline(null, null, 0)).toMatchObject({ percent: null });
	});

	it("flags an early reading and a brand with no rivals tracked", () => {
		expect(headline(1, null, 12, [])).toMatchObject({ early: true, hasRivals: false });
		expect(headline(1, null, 30)).toMatchObject({ early: false, hasRivals: true });
	});
});
