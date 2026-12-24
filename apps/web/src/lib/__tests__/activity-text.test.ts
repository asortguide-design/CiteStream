import { expect, it } from "vitest";
import { ACTIVITY_AREAS, activityText, groupByDay } from "@/lib/activity-text";
import { calendarDayInTimezone } from "@/lib/timezone-utils";
import { ACTIVITY_KINDS } from "@/server/activity";

it("has words and a filter for every kind of entry, and copes with one it doesn't know", () => {
	for (const kind of ACTIVITY_KINDS) {
		expect(activityText(kind)).not.toBe(activityText("something.else"));
		expect(Object.keys(ACTIVITY_AREAS)).toContain(kind.split(".")[0]);
	}
	expect(activityText("something.else")).toBeTruthy();
});

it("splits days where the reader's day changes, not UTC's", () => {
	const entries = ["2026-03-02T01:00:00Z", "2026-03-01T19:00:00Z", "2026-03-01T17:00:00Z"].map((createdAt) => ({
		createdAt,
	}));
	const inIndia = groupByDay(entries, (iso) => calendarDayInTimezone("Asia/Kolkata", new Date(iso)));
	expect(inIndia.map((group) => [group.day, group.entries.length])).toEqual([
		["2026-03-02", 2],
		["2026-03-01", 1],
	]);
});
