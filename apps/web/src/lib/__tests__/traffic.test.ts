import { describe, expect, it } from "vitest";
import { shouldRefresh, trafficSeries, weeklyPoints } from "@/lib/traffic";

const dates = Array.from({ length: 16 }, (_, i) => `2026-03-${String(i + 1).padStart(2, "0")}`);

describe("trafficSeries", () => {
	it("fills quiet days with zero, ignores days outside the range, and leads with the busiest", () => {
		const series = trafficSeries(
			[
				{ day: "2026-03-01", assistant: "claude", sessions: 2 },
				{ day: "2026-03-02", assistant: "chatgpt", sessions: 5 },
				{ day: "2026-02-01", assistant: "claude", sessions: 100 },
			],
			dates.slice(0, 3),
		);
		expect(series).toEqual([
			{ assistant: "chatgpt", sessions: 5, values: [0, 5, 0] },
			{ assistant: "claude", sessions: 2, values: [2, 0, 0] },
		]);
	});
});

describe("weeklyPoints", () => {
	it("keeps only full weeks, counted back from the last day", () => {
		const weeks = weeklyPoints(
			dates,
			new Map(dates.map((day) => [day, 1])),
			new Map([
				["2026-03-10", { runs: 4, mentions: 1 }],
				["2026-03-16", { runs: 6, mentions: 4 }],
			]),
		);
		expect(weeks).toEqual([
			{ from: "2026-03-03", to: "2026-03-09", visits: 7, mentionRate: null, runs: 0 },
			{ from: "2026-03-10", to: "2026-03-16", visits: 7, mentionRate: 0.5, runs: 10 },
		]);
	});
});

describe("shouldRefresh", () => {
	const now = Date.parse("2026-03-10T12:00:00Z");
	const at = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000).toISOString();

	it("refreshes a connection never synced or synced long ago, and leaves a fresh one", () => {
		expect(shouldRefresh({ lastSyncedAt: null, lastError: null, checkedAt: at(0) }, now)).toBe(true);
		expect(shouldRefresh({ lastSyncedAt: at(7), lastError: null, checkedAt: at(7) }, now)).toBe(true);
		expect(shouldRefresh({ lastSyncedAt: at(1), lastError: null, checkedAt: at(1) }, now)).toBe(false);
	});

	it("doesn't hammer a connection that just failed", () => {
		expect(shouldRefresh({ lastSyncedAt: at(20), lastError: "no_access", checkedAt: at(0.1) }, now)).toBe(false);
		expect(shouldRefresh({ lastSyncedAt: at(20), lastError: "no_access", checkedAt: at(1) }, now)).toBe(true);
	});
});
