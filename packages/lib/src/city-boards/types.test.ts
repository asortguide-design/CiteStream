import { describe, expect, it } from "vitest";
import { countBusinesses } from "./types";

describe("countBusinesses", () => {
	it("counts answers, joining the spellings of one business", () => {
		const named = [["DermaBay", "Derma Bay Clinic"], ["Derma Bay Clinic"], ["dermabay", "Glow"], ["Glow"], ["Once"]];
		const groups = [{ name: "DermaBay", spellings: ["DermaBay", "Derma Bay Clinic"] }];
		expect(countBusinesses(named, groups)).toEqual([
			{ name: "DermaBay", count: 3 },
			{ name: "Glow", count: 2 },
		]);
	});

	it("ignores a group whose name no answer used", () => {
		const groups = [{ name: "Made Up", spellings: ["Glow", "Shine"] }];
		expect(countBusinesses([["Glow"], ["Glow", "Shine"], ["Shine"]], groups)).toEqual([
			{ name: "Glow", count: 2 },
			{ name: "Shine", count: 2 },
		]);
	});
});
