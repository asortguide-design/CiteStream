import { describe, expect, it } from "vitest";
import { type LibraryPoint, quotedPoints, rankPoints, splitDocument, withinBudget } from "./points";

const lesson = (point: string, quote = "pages that answer first"): LibraryPoint => ({ point, quote });

describe("splitDocument", () => {
	it("keeps every character of a long document, cutting at line breaks", () => {
		const lines = Array.from({ length: 3000 }, (_, i) => `line ${i} of a long patent`);
		const parts = splitDocument(lines.join("\n"));
		expect(parts.length).toBeGreaterThan(1);
		expect(parts.flatMap((part) => part.split("\n"))).toEqual(lines);
	});

	it("still cuts text that has no line breaks", () => {
		const parts = splitDocument("x".repeat(100_000));
		expect(parts.join("")).toHaveLength(100_000);
		expect(Math.max(...parts.map((part) => part.length))).toBeLessThanOrEqual(40_000);
	});

	it("has no parts for a blank document", () => {
		expect(splitDocument(" \n ")).toEqual([]);
	});
});

describe("quotedPoints", () => {
	it("keeps a lesson whose quote is in the text, whatever the PDF did to its line breaks", () => {
		const text = "We found that pages that an-\nswer   first are cited more.";
		expect(quotedPoints([lesson("Answer first.", "Pages that answer first are cited more")], text)).toHaveLength(1);
	});

	it("drops a lesson whose quote isn't there or is too short to mean anything", () => {
		const points = [lesson("Buy links.", "Paid links always work"), lesson("Vague.", "pages")];
		expect(quotedPoints(points, "We looked at pages.")).toEqual([]);
	});
});

describe("rankPoints", () => {
	it("takes the best lesson of every part before the second of any, without repeats", () => {
		const ranked = rankPoints([
			[lesson("a1"), lesson("a2")],
			[lesson("b1"), lesson("A1!")],
		]);
		expect(ranked.map(({ point }) => point)).toEqual(["a1", "b1", "a2"]);
	});
});

describe("withinBudget", () => {
	it("stops before the first lesson that doesn't fit", () => {
		expect(withinBudget([lesson("12345"), lesson("12345"), lesson("1")], 9)).toHaveLength(1);
	});
});
