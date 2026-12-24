import { describe, expect, it } from "vitest";
import {
	comparablePromptIds,
	comparePeriods,
	type PeriodComparison,
	type PeriodCounts,
	previousDays,
} from "@/lib/period-changes";
import type { PerPromptRunStats } from "@/lib/rollup-read";
import { NO_ASSESSMENTS } from "@/lib/sentiment";

function question(
	id: string,
	runs: number,
	mentioned: number,
	extra: Partial<PerPromptRunStats> = {},
): PerPromptRunStats {
	return {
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
	};
}

const rival = (competitor: string, runs: number) => ({ ...NO_ASSESSMENTS, competitor, runs });
const model = (name: string, runs: number, mentioned: number) => ({
	...NO_ASSESSMENTS,
	model: name,
	runs,
	brand_mentioned_runs: mentioned,
	competitor_runs: 0,
	competitor_mentions: 0,
});
const cited = (domain: string, count: number) => ({ prompt_id: "p1", domain, count });

/** 100 answers a period, unless the questions say otherwise. */
const counts = (part: Partial<PeriodCounts> = {}): PeriodCounts => ({
	questions: [question("p1", 100, 50)],
	rivals: [],
	models: [],
	citations: [],
	...part,
});

const compare = (before: Partial<PeriodCounts>, after: Partial<PeriodCounts>, rest: Partial<PeriodComparison> = {}) =>
	comparePeriods({
		prompts: [
			{ id: "p1", value: "best earbuds" },
			{ id: "p2", value: "best speakers" },
		],
		before: counts(before),
		after: counts(after),
		ownerOf: () => null,
		...rest,
	});

describe("comparePeriods", () => {
	it("finds nothing when nothing moved", () => {
		expect(compare({}, {})).toEqual([]);
	});

	it("reports a question the brand lost, with both rates and the answers behind them", () => {
		const [lost, ...rest] = compare({ questions: [question("p1", 40, 30)] }, { questions: [question("p1", 50, 10)] });
		expect(rest).toEqual([]);
		expect(lost).toMatchObject({
			id: "question:loss:p1",
			direction: "loss",
			subject: "best earbuds",
			promptId: "p1",
			before: 0.75,
			after: 0.2,
			answersBefore: 40,
			answersAfter: 50,
		});
	});

	it("ignores a swing resting on too few answers", () => {
		expect(compare({ questions: [question("p1", 9, 9)] }, { questions: [question("p1", 60, 0)] })).toEqual([]);
	});

	it("ignores a move chance would explain", () => {
		// 50% to 62% over 16 answers each: two answers' difference.
		expect(compare({ questions: [question("p1", 16, 8)] }, { questions: [question("p1", 16, 10)] })).toEqual([]);
	});

	it("ignores a move too small to matter, however many answers back it", () => {
		expect(
			compare({ questions: [question("p1", 20000, 10000)] }, { questions: [question("p1", 20000, 10800)] }),
		).toEqual([]);
	});

	it("reports a rival rising as a loss, and falling as a gain", () => {
		const found = compare(
			{ rivals: [rival("Sonaq", 20), rival("Boltline", 60)] },
			{ rivals: [rival("Sonaq", 50), rival("Boltline", 30)] },
		);
		expect(found.map(({ kind, subject, direction }) => [kind, subject, direction])).toEqual([
			["rival", "Sonaq", "loss"],
			["rival", "Boltline", "gain"],
		]);
	});

	it("reports a rival named for the first time", () => {
		expect(compare({}, { rivals: [rival("Newcomer", 20)] })).toMatchObject([{ before: 0, after: 0.2 }]);
	});

	it("skips an assistant only one period asked", () => {
		expect(compare({ models: [] }, { models: [model("claude", 80, 80)] })).toEqual([]);
		expect(compare({ models: [model("claude", 80, 20)] }, { models: [model("claude", 80, 60)] })).toMatchObject([
			{ kind: "assistant", subject: "claude", direction: "gain" },
		]);
	});

	it("scores sentiment over the answers that were judged, not every answer", () => {
		const before = question("p1", 100, 50, { positive_runs: 30, neutral_runs: 5 });
		const after = question("p1", 100, 50, { positive_runs: 5, negative_runs: 30 });
		const found = compare({ questions: [before] }, { questions: [after] });
		expect(found.map((item) => item.id)).toEqual(["sentiment:loss:all", "sentiment:loss:p1"]);
		expect(found[0]).toMatchObject({ answersBefore: 35, answersAfter: 35, promptId: null });
	});

	describe("sources", () => {
		const ownerOf = (domain: string) =>
			domain === "tarang.in" ? "brand" : domain === "sonaq.com" ? "competitor" : null;

		it("reports domains that appeared and dropped out, counted in citations", () => {
			const found = compare(
				{ citations: [cited("old.com", 12)] },
				{ citations: [cited("new.com", 5), cited("new.com", 5)] },
				{ ownerOf },
			);
			expect(found.map(({ subject, before, after, direction }) => [subject, before, after, direction])).toEqual([
				["old.com", 12, 0, "loss"],
				["new.com", 0, 10, "gain"],
			]);
		});

		it("treats a rival's site appearing as bad news, and ranks the brand's own first", () => {
			const found = compare(
				{ citations: [cited("tarang.in", 10)] },
				{ citations: [cited("sonaq.com", 10), cited("blog.com", 10)] },
				{ ownerOf },
			);
			expect(found.map(({ subject, direction, owner }) => [subject, direction, owner])).toEqual([
				["tarang.in", "loss", "brand"],
				["sonaq.com", "loss", "competitor"],
				["blog.com", "gain", null],
			]);
		});

		it("leaves out Google's own result pages, a few stray citations, and domains cited in both", () => {
			const both = cited("steady.com", 20);
			expect(
				compare(
					{ citations: [both] },
					{ citations: [both, cited("www.google.co.in", 40), cited("google.com", 40), cited("stray.com", 4)] },
				),
			).toEqual([]);
		});
	});
});

describe("comparablePromptIds", () => {
	it("keeps only prompts that ran in both periods", () => {
		const before = [question("a", 5, 0), question("b", 0, 0), question("c", 5, 0)];
		const after = [question("a", 5, 0), question("b", 5, 0), question("d", 5, 0)];
		expect(comparablePromptIds(before, after)).toEqual(["a"]);
	});
});

describe("previousDays", () => {
	it("steps back the same number of days, across a month's end", () => {
		expect(previousDays("2026-03-01", "2026-03-07")).toEqual({ from: "2026-02-22", to: "2026-02-28", days: 7 });
	});

	it("handles a single day", () => {
		expect(previousDays("2026-01-01", "2026-01-01")).toEqual({ from: "2025-12-31", to: "2025-12-31", days: 1 });
	});
});
