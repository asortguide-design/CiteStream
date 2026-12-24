import type { KeywordData, RankedKeyword } from "@workspace/lib/search-data/types";
import { describe, expect, it } from "vitest";
import { citedWithoutLink, compareKeywords, extendHistory, sameSite } from "@/lib/search-data";

const ranked = (keyword: string, position: number): RankedKeyword => ({
	keyword,
	position,
	volume: null,
	difficulty: null,
	intent: null,
	cpc: null,
	url: null,
	visits: null,
	clicks: null,
	impressions: null,
});

const check = (keywords: RankedKeyword[], total = keywords.length): KeywordData => ({
	version: 1,
	kind: "keywords",
	total,
	topThree: 0,
	topTen: 4,
	visits: 10,
	keywords,
	history: [],
});

describe("compareKeywords", () => {
	it("counts places gained, lost, new and gone", () => {
		const { rows, movement } = compareKeywords(
			check([ranked("Up", 3), ranked("down", 9), ranked("fresh", 5), ranked("same", 7.4)]),
			check([ranked("up", 8), ranked("down", 4), ranked("gone", 2), ranked("same", 7)]),
		);
		expect(rows.map((row) => [row.change, row.isNew])).toEqual([
			[5, false],
			[-5, false],
			[null, true],
			[0, false],
		]);
		expect(movement).toEqual({ up: 1, down: 1, entered: 1, left: 1 });
	});

	it("doesn't call a keyword new or gone when a list was cut short", () => {
		const { rows, movement } = compareKeywords(check([ranked("a", 3)], 900), check([ranked("b", 3)], 900));
		expect(rows[0].isNew).toBe(false);
		expect(movement).toEqual({ up: 0, down: 0, entered: null, left: null });
	});

	it("has no movement on the first check", () => {
		expect(compareKeywords(check([ranked("a", 3)]), null).movement).toBeNull();
	});
});

describe("extendHistory", () => {
	it("lets the newest check stand for its month", () => {
		const past = [
			{ month: "2026-11", total: 1, topTen: 1, visits: 1 },
			{ month: "2026-12", total: 2, topTen: 2, visits: 2 },
		];
		expect(extendHistory(past, check([ranked("a", 1)]), "2026-12")).toEqual([
			past[0],
			{ month: "2026-12", total: 1, topTen: 4, visits: 10 },
		]);
	});
});

describe("citedWithoutLink", () => {
	const cited = [
		{ domain: "small.example", citations: 2 },
		{ domain: "blog.links.example", citations: 90 },
		{ domain: "big.example", citations: 40 },
		{ domain: "rival.example", citations: 70 },
	];
	it("leaves out linking and excluded sites, subdomains included", () => {
		const linking = [{ domain: "links.example", links: 1, strength: null, firstSeen: null }];
		expect(citedWithoutLink(cited, linking, ["rival.example"], 5).map((site) => site.domain)).toEqual([
			"big.example",
			"small.example",
		]);
	});
	it("doesn't take a shared ending for the same site", () => {
		expect(sameSite("notlinks.example", "links.example")).toBe(false);
	});
});
