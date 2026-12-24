import { db } from "@workspace/lib/db/db";
import {
	brandFacts,
	factCheckedRuns,
	factFindings,
	personaPrompts,
	personas,
	promptRuns,
	prompts,
	runExtractions,
	runMentions,
} from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { checkAnswers, getFactCheckState, reviewFindings } from "@/server/fact-check";
import { addFacts, deleteFact, updateFact } from "@/server/facts";
import { addPersonaQuestions, createPersona, deletePersona, draftWordings, getPersonas } from "@/server/personas";
import { createBrand, deleteBrand } from "@/test/integration/stats-fixtures";

const complete = vi.hoisted(() => vi.fn());
vi.mock("@workspace/lib/onboarding", async (original) => ({
	...(await original<typeof import("@workspace/lib/onboarding")>()),
	runStructuredCompletionPrompt: complete,
}));
vi.mock("@/lib/job-scheduler", () => ({
	createPromptJobScheduler: vi.fn(),
	createMultiplePromptJobSchedulers: vi.fn(),
	removePromptJobScheduler: vi.fn(),
}));

let brandId: string;
let otherBrandId: string;
let question: string;
let otherQuestion: string;

const CLAIM = "its warranty lasts only six months";

async function answer(text: string, mentioned = true): Promise<string> {
	const [run] = await db
		.insert(promptRuns)
		.values({
			promptId: question,
			brandId,
			model: "chatgpt",
			version: "test",
			provider: "stub",
			webSearchEnabled: false,
			rawOutput: {},
		})
		.returning({ id: promptRuns.id });
	await db.insert(runExtractions).values({ runId: run.id, textContent: text });
	await db.insert(runMentions).values({ runId: run.id, brandMentioned: mentioned, competitorsMentioned: [] });
	return run.id;
}

beforeAll(async () => {
	brandId = await createBrand();
	otherBrandId = await createBrand();
	const rows = await db
		.insert(prompts)
		.values([
			{ brandId, value: "best earbuds", tags: ["buying"], country: "DE", language: "en" },
			{ brandId: otherBrandId, value: "best phones" },
		])
		.returning({ id: prompts.id });
	[question, otherQuestion] = rows.map((row) => row.id);
});

afterAll(async () => {
	await deleteBrand(brandId);
	await deleteBrand(otherBrandId);
});

beforeEach(() => {
	complete.mockReset();
});

describe("facts", () => {
	const draft = { topic: "Price", statement: "Costs 10 euros.", sourceUrl: null };

	it("can't be changed or deleted from another brand", async () => {
		const [fact] = await addFacts(brandId, [draft]);
		await expect(updateFact(otherBrandId, fact.id, { ...draft, statement: "Free." })).rejects.toThrow();
		await expect(deleteFact(otherBrandId, fact.id)).rejects.toThrow();
		const [kept] = await db.select().from(brandFacts).where(eq(brandFacts.id, fact.id));
		expect(kept.statement).toBe(draft.statement);
		await deleteFact(brandId, fact.id);
	});

	it("are kept once however often they're added", async () => {
		const [fact] = await addFacts(brandId, [draft, { ...draft, statement: "costs 10 euros." }]);
		await expect(addFacts(brandId, [draft])).rejects.toThrow();
		await deleteFact(brandId, fact.id);
	});
});

describe("checking answers against facts", () => {
	it("keeps only claims the answer makes, and doesn't pay for the same answer twice", async () => {
		const run = await answer(`Fine sound, but **${CLAIM}**.`);
		await answer("Another brand entirely.", false);
		const [fact] = await addFacts(brandId, [{ topic: "Warranty", statement: "One year.", sourceUrl: null }]);
		expect(await getFactCheckState(brandId)).toMatchObject({ checked: 0, remaining: 1 });

		complete.mockResolvedValue({
			object: {
				conflicts: [
					{ answer: "A1", fact: "F1", claim: CLAIM, explanation: "It says six months." },
					{ answer: "A1", fact: "F1", claim: "there is no warranty at all", explanation: "Invented." },
					{ answer: "A9", fact: "F1", claim: CLAIM, explanation: "No such answer." },
				],
			},
			modelVersion: "test",
		});
		expect(await checkAnswers(brandId)).toEqual({ checked: 1, found: 1, failed: 0 });
		expect(await checkAnswers(brandId)).toEqual({ checked: 0, found: 0, failed: 0 });
		expect(complete).toHaveBeenCalledTimes(1);

		const { findings, remaining } = await getFactCheckState(brandId);
		expect(remaining).toBe(0);
		expect(findings).toHaveLength(1);
		expect(findings[0]).toMatchObject({ claim: CLAIM, statement: "One year.", status: "open", promptId: question });

		await expect(reviewFindings(otherBrandId, [findings[0].id], "dismissed")).rejects.toThrow();
		await reviewFindings(brandId, [findings[0].id], "dismissed");

		// The same claim in a new answer keeps the decision already made about it.
		await answer(`Again, ${CLAIM}.`);
		await checkAnswers(brandId);
		const again = await getFactCheckState(brandId);
		expect(again.findings.map((finding) => finding.status)).toEqual(["dismissed", "dismissed"]);

		await updateFact(brandId, fact.id, { topic: "Warranty", statement: "Two years.", sourceUrl: null });
		expect(await getFactCheckState(brandId)).toMatchObject({ checked: 0, remaining: 2, findings: [] });

		complete.mockRejectedValue(new Error("no model"));
		await expect(checkAnswers(brandId)).rejects.toThrow();
		expect(await getFactCheckState(brandId)).toMatchObject({ checked: 0, remaining: 2 });

		await deleteFact(brandId, fact.id);
		await db.delete(factFindings).where(eq(factFindings.brandId, brandId));
		await db.delete(factCheckedRuns).where(eq(factCheckedRuns.runId, run));
	});
});

describe("personas", () => {
	const student = { name: "Student", role: "College student", priorities: ["price"] };
	const wording = () => ({ sourcePromptId: question, value: "I'm a student, which earbuds are cheap and good?" });

	it("falls back to a plain wording when the writer fails", async () => {
		complete.mockRejectedValue(new Error("no model"));
		const [drafted] = await draftWordings(brandId, student, [question]);
		expect(drafted).toMatchObject({ sourcePromptId: question, written: false });
		expect(drafted.text).toContain("best earbuds");
	});

	it("refuses another brand's questions and leaves nothing behind", async () => {
		await expect(draftWordings(brandId, student, [otherQuestion])).rejects.toThrow();
		await expect(
			createPersona(brandId, student, [wording(), { sourcePromptId: otherQuestion, value: "x" }]),
		).rejects.toThrow();
		expect(await db.select().from(personas).where(eq(personas.brandId, brandId))).toEqual([]);
		expect(await db.select().from(prompts).where(eq(prompts.brandId, brandId))).toHaveLength(1);
	});

	it("saves wordings as tagged prompts asked where the question is asked, on their own rather than as a variant", async () => {
		const persona = await createPersona(brandId, student, [wording()]);
		const [link] = await db.select().from(personaPrompts).where(eq(personaPrompts.personaId, persona.id));
		const [saved] = await db.select().from(prompts).where(eq(prompts.id, link.promptId));
		expect(saved).toMatchObject({
			value: wording().value,
			tags: ["persona", "persona: student"],
			country: "DE",
			language: "en",
			parentId: null,
			enabled: true,
		});

		const { personas: listed, choices } = await getPersonas(brandId, "UTC");
		expect(listed[0].questions).toMatchObject([{ question: "best earbuds", wording: wording().value }]);
		expect(choices.map((choice) => choice.id)).toEqual([question]);

		await expect(createPersona(brandId, { ...student, name: "student" }, [])).rejects.toThrow();
		await expect(addPersonaQuestions(otherBrandId, persona.id, [])).rejects.toThrow();
		await expect(deletePersona(otherBrandId, persona.id, "delete")).rejects.toThrow();

		await deletePersona(brandId, persona.id, "pause");
		const [paused] = await db.select().from(prompts).where(eq(prompts.id, link.promptId));
		expect(paused.enabled).toBe(false);
	});
});
