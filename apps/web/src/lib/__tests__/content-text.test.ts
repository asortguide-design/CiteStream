import { describe, expect, it } from "vitest";
import { type CheckId, checkReadiness, countWords, findGaps, firstParagraph, linkedUrls } from "@/lib/content-text";

const question = "best earbuds for calls in noisy streets";
const complete = `The best earbuds for calls in noisy streets have several microphones, a snug fit and some protection from wind.

## Why Microphones Matter

Read [this guide](https://guide.example/calls).

## Side by Side

| Model | Microphones |
| --- | --- |
| One | 4 |
`;

function failing(body: string, over: { format?: "guide" | "comparison"; questions?: string[] } = {}): CheckId[] {
	return checkReadiness({
		body,
		format: over.format ?? "comparison",
		questions: over.questions ?? [question],
		website: "https://www.acme.example",
	})
		.filter((check) => !check.passed)
		.map((check) => check.id);
}

describe("checkReadiness", () => {
	it("passes a complete draft", () => {
		expect(failing(complete)).toEqual([]);
	});

	it("fails every check on an empty draft", () => {
		expect(failing("")).toEqual(["answers-first", "headings", "source", "table", "gaps"]);
	});

	it("wants a table only for formats that compare things", () => {
		const noTable = complete.replace(/\|.*\n/g, "");
		expect(failing(noTable)).toEqual(["table"]);
		expect(failing(noTable, { format: "guide" })).toEqual([]);
	});

	it("doesn't count the brand's own pages, or its subdomains, as a source", () => {
		expect(failing(complete.replace("guide.example", "acme.example"))).toEqual(["source"]);
		expect(failing(complete.replace("guide.example", "blog.acme.example"))).toEqual(["source"]);
	});

	it("isn't satisfied by an opening about something else, or one that is only a gap", () => {
		const vague = "Technology has changed a great deal over the years and there is now more choice than ever before.";
		expect(failing(complete.replace(/^.*\n/, `${vague}\n`))).toEqual(["answers-first"]);
		expect(
			failing(complete.replace(/^.*\n/, `[ADD: ${question} answered in a sentence or two of your own]\n`)),
		).toEqual(["answers-first", "gaps"]);
	});

	it("ignores headings and tables inside code", () => {
		expect(failing(`\`\`\`\n${complete}\n\`\`\``)).toContain("headings");
	});

	it("matches questions written in other scripts", () => {
		const hindi = "3000 रुपये से कम में सबसे अच्छे वायरलेस ईयरबड्स";
		const body = `${hindi} वे हैं जिनकी बैटरी लंबी चले और जिनके माइक सड़क के शोर में भी आपकी आवाज़ साफ़ पहुँचाएँ।\n`;
		expect(failing(body, { questions: [hindi] })).not.toContain("answers-first");
	});
});

describe("reading markdown", () => {
	it("finds the first paragraph past headings and lists", () => {
		expect(firstParagraph("# Title\nOpening line.\n\nNext")).toBe("Opening line.");
		expect(firstParagraph("- item\n\nOpening line.")).toBe("Opening line.");
	});

	it("counts the words a reader sees", () => {
		expect(countWords("## Two words\n\n[linked text](https://a.example/some/long/path) don't")).toBe(5);
	});

	it("locates gaps so the editor can select them", () => {
		const body = "Costs [ADD: price] and lasts [add: hours].";
		expect(findGaps(body).map((gap) => body.slice(gap.start, gap.end))).toEqual(["[ADD: price]", "[add: hours]"]);
	});

	it("collects links but not images", () => {
		expect(linkedUrls("![x](https://i.example/a.png) [y](https://a.example/) https://b.example/z")).toEqual([
			"https://a.example/",
			"https://b.example/z",
		]);
	});

	it("stays fast on a long run of unclosed brackets", () => {
		const start = performance.now();
		const hostile = "[".repeat(100_000) + "[ADD:".repeat(20_000);
		countWords(hostile);
		findGaps(hostile);
		linkedUrls(hostile);
		expect(performance.now() - start).toBeLessThan(2000);
	});
});
