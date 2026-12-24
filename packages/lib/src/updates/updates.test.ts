import { describe, expect, it } from "vitest";
import { compareWeeks } from "./figures";
import { lastWeeklyTime } from "./preferences";

describe("lastWeeklyTime", () => {
	it("is Monday 04:00 UTC, and last week's until that hour comes", () => {
		const at = (time: string) => lastWeeklyTime(new Date(time)).toISOString();
		expect(at("2026-12-24T10:00:00Z")).toBe("2026-12-21T04:00:00.000Z");
		expect(at("2026-12-27T23:00:00Z")).toBe("2026-12-21T04:00:00.000Z");
		expect(at("2026-12-28T03:59:00Z")).toBe("2026-12-21T04:00:00.000Z");
		expect(at("2026-12-28T04:00:00Z")).toBe("2026-12-28T04:00:00.000Z");
	});
});

describe("compareWeeks", () => {
	it("calls a change only when chance can't explain it, and nothing on too few answers", () => {
		expect(compareWeeks({ answers: 200, brand: 40 }, { answers: 200, brand: 90 })?.direction).toBe("up");
		expect(compareWeeks({ answers: 200, brand: 90 }, { answers: 200, brand: 40 })?.direction).toBe("down");
		expect(compareWeeks({ answers: 20, brand: 8 }, { answers: 20, brand: 10 })?.direction).toBe("same");
		expect(compareWeeks({ answers: 4, brand: 0 }, { answers: 200, brand: 90 })).toBeNull();
	});
});
