import { describe, expect, it } from "vitest";
import { enrichReport, notesSection } from "@/server/opportunities";

const digest = { prompts: [{ id: "p1", value: "best kettle" }], citationsByPrompt: new Map() };
const notes = [{ id: "a" }, { id: "b" }];

const written = (title: string, why: string, notesUsed: string[]) => ({
	summary: ["Rivals lead on reviews [note-1]."],
	risks: ["Hard to win (note-1, note-2)"],
	opportunities: [{ category: "creation" as const, title, why, relatedPrompts: ["Best kettle"], notesUsed }],
});

describe("a report built on the library", () => {
	it("keeps what it rests on out of the report", () => {
		const { report, libraryPoints } = enrichReport(
			written("Answer first", "Answers quote openings (note-2).", ["note-2", "note-2", "note-9", "none"]),
			digest,
			notes,
		);
		expect(libraryPoints).toEqual({ "opportunity:creation:answer-first": ["b"] });
		expect(JSON.stringify(report)).not.toContain("note");
		expect(report).toMatchObject({
			summary: ["Rivals lead on reviews."],
			risks: ["Hard to win"],
			opportunities: [{ why: "Answers quote openings.", relatedPrompts: [{ promptId: "p1" }] }],
		});
	});

	it("says nothing about notes when the library is empty", () => {
		expect(notesSection([])).toBe("");
		expect(notesSection([{ point: "Answer\nfirst." }])).toContain("note-1: Answer first.");
	});
});
