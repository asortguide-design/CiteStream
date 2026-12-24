import { matchesTagFilter, sanitizeUserTags } from "@workspace/lib/tag-utils";
import { describe, expect, it } from "vitest";
import { acceptWordings, personaTags, plainWording, standingOf, visibilityGap } from "@/lib/personas";
import { parseTagFilter } from "@/server/prompt-resolution";

const buyer = { role: "Office manager", priorities: ["Price", "easy returns"] };

describe("wording a question for a persona", () => {
	it("falls back to a plain sentence", () => {
		expect(plainWording(buyer, "best headsets")).toBe(
			"I'm an office manager and care about price and easy returns. best headsets",
		);
		expect(plainWording({ role: "a HR lead", priorities: ["ROI"] }, "x")).toBe("I'm a HR lead and care about ROI. x");
	});

	it("takes the writer's version by id and falls back for what's missing", () => {
		const raw = {
			wordings: [
				{ question: "Q2", text: " As an office manager, which?  " },
				{ question: "Q9", text: "?" },
			],
		};
		expect(acceptWordings(raw, ["one", "two"], buyer, ["Acme"])).toEqual([
			{ text: plainWording(buyer, "one"), written: false },
			{ text: "As an office manager, which?", written: true },
		]);
		expect(acceptWordings(null, ["one"], buyer, [])[0].written).toBe(false);
	});

	it("refuses a wording that brings the brand up when the question didn't", () => {
		const raw = { wordings: [{ question: "Q1", text: "Is ACME good for offices?" }] };
		expect(acceptWordings(raw, ["best headsets"], buyer, ["Acme"])[0].written).toBe(false);
		expect(acceptWordings(raw, ["is Acme good"], buyer, ["Acme"])[0].written).toBe(true);
	});
});

it("tags survive the comma-separated tag filter", () => {
	const tags = sanitizeUserTags(personaTags("Budget Buyer, India"));
	expect(tags).toEqual(["persona", "persona: budget buyer india"]);
	expect(matchesTagFilter(tags, parseTagFilter(tags[1]))).toBe(true);
});

describe("comparing standings", () => {
	const stats = (prompt_id: string, runs: number, mentioned: number) => ({
		prompt_id,
		runs,
		brand_mentioned_runs: mentioned,
		position_sum: mentioned * 2,
		positioned_runs: mentioned,
	});

	it("adds up only the prompts asked for", () => {
		expect(
			standingOf(
				["a", "b"],
				[stats("a", 10, 5), stats("b", 30, 5), stats("c", 99, 99)],
				[
					{ prompt_id: "a", competitor: "X", runs: 8 },
					{ prompt_id: "a", competitor: "Y", runs: 5 },
					{ prompt_id: "b", competitor: "Y", runs: 5 },
					{ prompt_id: "c", competitor: "Z", runs: 99 },
				],
			),
		).toEqual({ answers: 40, visibility: 0.25, position: 2, leader: { name: "Y", visibility: 0.25 } });
	});

	it("has nothing to say without answers, and no gap with too few", () => {
		const none = standingOf(["a"], [], []);
		expect(none).toEqual({ answers: 0, visibility: null, position: null, leader: null });
		const some = standingOf(["a"], [stats("a", 40, 20)], []);
		expect(visibilityGap(some, none)).toBeNull();
		expect(visibilityGap(some, standingOf(["b"], [stats("b", 40, 30)], []))).toBe(-25);
	});
});
