import { describe, expect, it } from "vitest";
import { factsToCsv, MAX_FACTS, parseFactLines, parseFactsCsv, toSourceUrl } from "@/lib/facts";

describe("pasting facts", () => {
	it("splits a line at its first colon and keeps later ones", () => {
		expect(parseFactLines("Support hours: Monday to Friday, 9:00 to 18:00\n\n- Returns：30 days").added).toEqual([
			{ topic: "Support hours", statement: "Monday to Friday, 9:00 to 18:00", sourceUrl: null },
			{ topic: "Returns", statement: "30 days", sourceUrl: null },
		]);
	});

	it("reports lines it can't use instead of dropping them quietly", () => {
		const result = parseFactLines("No colon here\nhttps://shop.example/warranty\nPrice:\nWarranty: One year");
		expect(result.added).toHaveLength(1);
		expect(result.unusable).toEqual(["No colon here", "https://shop.example/warranty", "Price:"]);
	});

	it("skips facts already listed, and repeats within the paste", () => {
		const existing = [{ topic: "Warranty", statement: "One year." }];
		const result = parseFactLines("warranty:  one   year.\nReturns: 30 days\nReturns: 30 days", existing);
		expect(result).toMatchObject({ duplicates: 2, added: [{ topic: "Returns" }] });
	});

	it("stops at the limit and counts what didn't fit", () => {
		const existing = Array.from({ length: MAX_FACTS - 1 }, (_, index) => ({ topic: "T", statement: `${index}` }));
		expect(parseFactLines("A: x\nB: y", existing)).toMatchObject({ added: [{ topic: "A" }], overLimit: 1 });
	});
});

describe("facts as CSV", () => {
	it("reads back what it wrote, whatever the text holds", () => {
		const facts = [
			{ topic: "Price, tax", statement: 'Says "₹2,499"\nincluding tax', sourceUrl: "https://shop.example/p?a=1" },
			{ topic: "=Formula", statement: "+91 80 5550 0100", sourceUrl: null },
		];
		expect(parseFactsCsv(factsToCsv(facts)).added).toEqual(facts);
	});

	it("finds columns by heading in any order, and reads a file without headings", () => {
		expect(parseFactsCsv("Source URL,Statement,Topic\nshop.example/a,One year,Warranty").added).toEqual([
			{ topic: "Warranty", statement: "One year", sourceUrl: "https://shop.example/a" },
		]);
		expect(parseFactsCsv("Warranty,One year").added).toHaveLength(1);
	});

	it("refuses a row whose source isn't a web address", () => {
		expect(parseFactsCsv("topic,statement,source\nA,b,javascript:alert(1)")).toMatchObject({
			added: [],
			unusable: ["A, b, javascript:alert(1)"],
		});
	});

	it("handles an empty file", () => {
		expect(parseFactsCsv("")).toMatchObject({ added: [] });
	});
});

describe("source addresses", () => {
	it.each([
		["shop.example/x", "https://shop.example/x"],
		["http://shop.example", "http://shop.example"],
		["", null],
		["see the box", null],
		["data:text/html,x", null],
		["localhost", null],
	])("reads %j", (value, expected) => {
		expect(toSourceUrl(value)).toBe(expected);
	});
});
