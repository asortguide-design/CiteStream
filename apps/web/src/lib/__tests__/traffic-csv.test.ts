import { describe, expect, it } from "vitest";
import { parseDay, readTrafficCsv } from "@/lib/traffic-csv";

const TODAY = "2026-03-10";

describe("readTrafficCsv", () => {
	it("keeps AI visits, adds up repeats, and sets other sources aside", () => {
		const read = readTrafficCsv(
			[
				"date,source,landing page,sessions,conversions,revenue",
				"2026-03-01,chatgpt.com,https://shop.example/a?utm=1,10,1,500",
				"20260301,https://chatgpt.com/,/a/,5,,",
				"2026-03-01,google,/a,900,3,1",
				'2026-03-02,perplexity.ai / referral,/b,"1,200",2,"1,500.50"',
			].join("\n"),
			TODAY,
		);
		expect(read.errors).toEqual([]);
		expect(read.otherSources).toBe(1);
		expect(read.rows).toEqual([
			{ day: "2026-03-01", assistant: "chatgpt", landingPage: "/a", sessions: 15, conversions: 1, revenue: 500 },
			{
				day: "2026-03-02",
				assistant: "perplexity",
				landingPage: "/b",
				sessions: 1200,
				conversions: 2,
				revenue: 1500.5,
			},
		]);
	});

	it("names the line and the reason for each row it can't use", () => {
		const read = readTrafficCsv(
			[
				"Date;Session source;Sessions;Key events;Total revenue",
				"01/03/2026;claude.ai;1;0;0",
				"2026-02-30;claude.ai;1;0;0",
				"2026-03-11;claude.ai;1;0;0",
				"2026-03-01;claude.ai;-1;0;0",
				"2026-03-01;claude.ai;1.5;0;0",
				"2026-03-01;claude.ai;1;x;0",
				"2026-03-01;claude.ai;1;0;free",
			].join("\n"),
			TODAY,
		);
		expect(read.rows).toEqual([]);
		expect(read.errors.map((e) => [e.line, e.problem])).toEqual([
			[2, "bad_date"],
			[3, "bad_date"],
			[4, "future_date"],
			[5, "bad_sessions"],
			[6, "bad_sessions"],
			[7, "bad_conversions"],
			[8, "bad_revenue"],
		]);
	});

	it("says when the file as a whole can't be read", () => {
		expect(readTrafficCsv("", TODAY).fileProblem).toBe("empty");
		expect(readTrafficCsv("date,visitors\n2026-03-01,3", TODAY).fileProblem).toBe("missing_columns");
	});
});

describe("parseDay", () => {
	it("refuses days that don't exist and orders it would have to guess", () => {
		expect(parseDay("2026-02-29")).toBeNull();
		expect(parseDay("03-01-2026")).toBeNull();
		expect(parseDay("2024-02-29")).toBe("2024-02-29");
	});
});
