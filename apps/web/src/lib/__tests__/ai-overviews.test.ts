import { describe, expect, it } from "vitest";
import { aiVisitsWindow, buildAiVisits, defaultAiOverviewSource, type VisitRow } from "@/lib/ai-overviews";

const now = new Date("2026-12-24T06:00:00Z");
const row = (key: string, clicks: number, impressions: number): VisitRow => ({ key, clicks, impressions });
const lists = { pages: [], countries: [], devices: [] };

describe("aiVisitsWindow", () => {
	it("ends on the last day Google has counted and compares an equally long period", () => {
		expect(aiVisitsWindow("1w", now)).toEqual({
			from: "2026-12-15",
			to: "2026-12-21",
			days: 7,
			previousFrom: "2026-12-08",
		});
	});

	it("never asks for days before Google's AI figures begin", () => {
		expect(aiVisitsWindow("all", now)).toMatchObject({ from: "2026-05-18", previousFrom: null });
		expect(aiVisitsWindow("1y", now)).toMatchObject({ from: "2026-05-18", previousFrom: null });
		expect(aiVisitsWindow("6m", now)).toMatchObject({ from: "2026-06-25", previousFrom: null });
	});

	it("keeps a custom range, cut to the days that are counted", () => {
		expect(aiVisitsWindow("2026-12-10..2026-12-24", now)).toMatchObject({ from: "2026-12-10", to: "2026-12-21" });
		expect(aiVisitsWindow("2026-12-23..2026-12-24", now)).toBeNull();
		expect(aiVisitsWindow("2026-01-01..2026-02-01", now)).toBeNull();
	});
});

describe("buildAiVisits", () => {
	const window = { from: "2026-12-04", to: "2026-12-06", days: 3, previousFrom: "2026-12-01" };

	it("totals the period, compares it, and counts a missing day as zero", () => {
		const visits = buildAiVisits(window, {
			...lists,
			ai: [row("2026-12-02", 1, 50), row("2026-12-04", 2, 60), row("2026-12-06", 1, 40)],
			all: [row("2026-12-01", 5, 90), row("2026-12-04", 10, 100), row("2026-12-06", 10, 100)],
		});
		expect(visits.figures.clicks).toMatchObject({ value: 3, before: 1 });
		expect(visits.figures.impressions).toMatchObject({ value: 100, before: 50 });
		expect(visits.figures.clickRate).toMatchObject({ value: 0.03, before: 0.02 });
		expect(visits.figures.clickShare).toMatchObject({ value: 0.15, before: 0.2 });
		expect(visits.figures.clicks.series).toEqual([
			{ date: "2026-12-04", value: 2 },
			{ date: "2026-12-05", value: 0 },
			{ date: "2026-12-06", value: 1 },
		]);
		expect(visits.figures.clickRate.series[1].value).toBeNull();
	});

	it("starts at the site's first figures, with nothing to compare, when Google didn't know it before", () => {
		const visits = buildAiVisits(window, {
			...lists,
			ai: [row("2026-12-06", 1, 40)],
			all: [row("2026-12-05", 3, 80), row("2026-12-06", 2, 90)],
		});
		expect(visits.dates).toEqual(["2026-12-05", "2026-12-06"]);
		expect(visits.figures.impressions).toMatchObject({ value: 40, before: null });
	});
});

describe("defaultAiOverviewSource", () => {
	const sources = (on: boolean, connected: boolean) => ({ searchConsole: { on, connected }, canTrackAnswers: true });

	it("opens on a side that has something to show", () => {
		expect(defaultAiOverviewSource(sources(true, true), true)).toBe("search_console");
		expect(defaultAiOverviewSource(sources(true, false), true)).toBe("dataforseo");
		expect(defaultAiOverviewSource(sources(false, true), true)).toBe("dataforseo");
		expect(defaultAiOverviewSource(sources(true, false), false)).toBe("search_console");
	});
});
