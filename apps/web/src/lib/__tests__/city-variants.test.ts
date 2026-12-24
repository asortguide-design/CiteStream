import { describe, expect, it } from "vitest";
import { cityVariants, nameCity, readCities } from "@/lib/city-variants";

describe("readCities", () => {
	it("reads lines and commas, without blanks or repeats", () => {
		expect(readCities("Jaipur\n New  Delhi , jaipur\n\nMumbai")).toEqual(["Jaipur", "New Delhi", "Mumbai"]);
	});
});

describe("nameCity", () => {
	it.each([
		["best dentist", "best dentist in Jaipur"],
		["Who is the best dentist?", "Who is the best dentist in Jaipur?"],
		["best dentist near me", "best dentist in Jaipur"],
		["best dentist in jaipur", "best dentist in jaipur"],
		["सबसे अच्छा डेंटिस्ट?", "सबसे अच्छा डेंटिस्ट, Jaipur?"],
	])("%s", (question, expected) => {
		expect(nameCity(question, "Jaipur")).toBe(expected);
	});

	it("doesn't mistake part of a word for the city", () => {
		expect(nameCity("best punctuation tool", "Pun")).toBe("best punctuation tool in Pun");
	});
});

describe("cityVariants", () => {
	it("leaves the wording alone when asked, and skips what's taken", () => {
		const sources = [{ id: "a", value: "best dentist" }];
		expect(cityVariants(sources, ["Jaipur", "Delhi"], false, (_, city) => city === "Delhi")).toEqual([
			{ sourceId: "a", city: "Jaipur", value: "best dentist" },
		]);
	});
});
