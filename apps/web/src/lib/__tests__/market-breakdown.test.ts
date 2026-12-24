import { describe, expect, it } from "vitest";
import { buildMarkets, type MarketInput, type MarketPrompt } from "@/lib/market-breakdown";
import type { PerPromptRunStats } from "@/lib/rollup-read";
import { NO_ASSESSMENTS } from "@/lib/sentiment";

const stat = (
	id: string,
	runs: number,
	mentioned: number,
	extra: Partial<PerPromptRunStats> = {},
): PerPromptRunStats => ({
	...NO_ASSESSMENTS,
	prompt_id: id,
	runs,
	brand_mentioned_runs: mentioned,
	competitor_runs: 0,
	competitor_mentions: 0,
	run_days: 1,
	last_run_at: null,
	last_run_date: null,
	...extra,
});
const prompt = (id: string, extra: Partial<MarketPrompt> = {}): MarketPrompt => ({
	id,
	value: `question ${id}`,
	parentId: null,
	country: null,
	language: null,
	city: null,
	...extra,
});
const named = (prompt_id: string, competitor: string, runs: number) => ({
	prompt_id,
	competitor,
	runs,
	date: "2026-01-01",
});

const build = (input: Partial<MarketInput>) =>
	buildMarkets({ brand: { country: "IN", language: "en" }, prompts: [], stats: [], competitors: [], ...input });

describe("buildMarkets", () => {
	it("falls back to the brand's market for each half a prompt leaves unset", () => {
		const { markets } = build({
			prompts: [prompt("a"), prompt("b", { language: "hi" }), prompt("c", { country: "IN", language: "en" })],
			stats: [stat("a", 10, 5), stat("b", 40, 10), stat("c", 10, 10)],
		});
		expect(markets.map(({ key, prompts, answers, visibility }) => [key, prompts, answers, visibility])).toEqual([
			["en-IN", 2, 20, 0.75],
			["hi-IN", 1, 40, 0.25],
		]);
	});

	it("ranks rivals by their share of the market's answers, summed over its prompts and days", () => {
		const { markets } = build({
			prompts: [prompt("a"), prompt("b")],
			stats: [stat("a", 10, 0), stat("b", 10, 0)],
			competitors: [named("a", "Sonaq", 4), named("a", "Boltline", 5), named("b", "Sonaq", 6)],
		});
		expect(markets[0].rivals).toEqual([
			{ name: "Sonaq", visibility: 0.5 },
			{ name: "Boltline", visibility: 0.25 },
		]);
	});

	it("shows no figures, rather than zero, for a market with no answers", () => {
		const { markets } = build({ prompts: [prompt("a", { country: "GB" })] });
		expect(markets[0]).toMatchObject({ answers: 0, visibility: null, position: null, sentiment: null, rivals: [] });
	});

	it("sets one question side by side across markets and flags where the answer differs", () => {
		const { questions } = build({
			prompts: [
				prompt("a", { value: "best earbuds" }),
				prompt("a-ae", { parentId: "a", country: "AE" }),
				prompt("a-hi", { parentId: "a", language: "hi" }),
				prompt("alone"),
			],
			stats: [stat("a", 20, 16), stat("a-ae", 20, 4), stat("a-hi", 3, 0)],
		});
		expect(questions).toHaveLength(1);
		expect(questions[0]).toMatchObject({ id: "a", value: "best earbuds", differs: true });
		// The thin Hindi sample doesn't stretch the gap.
		expect(questions[0].spread).toBeCloseTo(0.6);
		expect(questions[0].cells.map((cell) => cell.market)).toEqual(["en-IN", "en-AE", "hi-IN"]);
	});

	it("puts the widest gap first and questions it can't judge last", () => {
		const pair = (id: string, home: number, away: number, runs = 20) => ({
			prompts: [prompt(id), prompt(`${id}2`, { parentId: id, country: "GB" })],
			stats: [stat(id, runs, home), stat(`${id}2`, runs, away)],
		});
		const groups = [pair("same", 10, 10), pair("thin", 0, 2, 2), pair("apart", 20, 0)];
		const { questions } = build({
			prompts: groups.flatMap((group) => group.prompts),
			stats: groups.flatMap((group) => group.stats),
		});
		expect(questions.map(({ id, spread, differs }) => [id, spread, differs])).toEqual([
			["apart", 1, true],
			["same", 0, false],
			["thin", null, false],
		]);
	});

	it("keeps each city apart from its country, however the city was typed", () => {
		const { markets, questions } = build({
			prompts: [
				prompt("a"),
				prompt("b", { parentId: "a", city: "Jaipur" }),
				prompt("c", { parentId: "a", city: "jaipur" }),
				prompt("d", { parentId: "a", city: "Delhi" }),
			],
			stats: [],
		});
		expect(markets.map((market) => [market.city, market.prompts])).toEqual([
			[null, 1],
			["Delhi", 1],
			["Jaipur", 2],
		]);
		expect(questions[0].cells).toHaveLength(3);
	});
});
