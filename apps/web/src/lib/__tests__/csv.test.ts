import { describe, expect, it } from "vitest";
import { fromCsvCell, parseCsv, toCsv } from "@/lib/csv";

describe("toCsv", () => {
	it.each(["=1+1", "+cmd|' /C calc'!A0", "-2+3", "@SUM(A1)", "\t=1", "  =HYPERLINK(1)", "\r=1"])(
		"defuses %j so a spreadsheet shows it as text",
		(cell) => {
			expect(parseCsv(toCsv(["a"], [[cell]]))[1][0]).toBe(`'${cell}`);
		},
	);

	it("leaves negative numbers usable, whether typed or text", () => {
		expect(toCsv(["a", "b"], [[-5, "-5.25"]])).toBe("a,b\r\n-5,-5.25");
	});

	it("round-trips quotes, commas, line breaks and formula-like text", () => {
		const cells = ['say "hi"', "a,b", "two\nlines", "=not a formula", "plain", ""];
		const [, row] = parseCsv(toCsv(["1", "2", "3", "4", "5", "6"], [cells]));
		expect(row.map(fromCsvCell)).toEqual(cells);
	});

	it("writes missing values as empty cells", () => {
		expect(toCsv(["a", "b", "c"], [[null, undefined, 0]])).toBe("a,b,c\r\n,,0");
	});
});

describe("parseCsv", () => {
	it("drops the BOM and blank lines, and reads any line ending", () => {
		expect(parseCsv("\uFEFFa,b\r\n1,2\n\n3,4\r5,6")).toEqual([
			["a", "b"],
			["1", "2"],
			["3", "4"],
			["5", "6"],
		]);
	});

	it.each([";", "\t"])("reads files delimited with %j", (mark) => {
		expect(parseCsv(`a${mark}b\n1${mark}"x,y"`)).toEqual([
			["a", "b"],
			["1", "x,y"],
		]);
	});

	it("keeps trailing empty cells", () => {
		expect(parseCsv("a,b,c\n1,,")).toEqual([
			["a", "b", "c"],
			["1", "", ""],
		]);
	});

	it("returns nothing for an empty file", () => {
		expect(parseCsv("")).toEqual([]);
	});
});
