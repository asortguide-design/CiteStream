import { writeDraft } from "@workspace/lib/content/write";
import { db } from "@workspace/lib/db/db";
import { brandOpportunities, libraryDocuments } from "@workspace/lib/db/schema";
import { readWaitingDocuments } from "@workspace/lib/library/read";
import { runStructuredCompletionPrompt } from "@workspace/lib/onboarding";
import { getPageText } from "@workspace/lib/website-excerpt";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	addDocument,
	documentPoints,
	listDocuments,
	opportunitySources,
	removeDocument,
	removePoint,
	rereadDocument,
} from "@/server/library-core";
import { publishedOpportunities } from "@/server/opportunities-core";
import { createBrand, createPrompt, createRun, deleteBrand, rebuildRollups } from "@/test/integration/stats-fixtures";

vi.mock("@workspace/lib/onboarding", () => ({ runStructuredCompletionPrompt: vi.fn() }));
vi.mock("@workspace/lib/website-excerpt", () => ({ getWebsiteExcerpt: async () => "", getPageText: vi.fn() }));

const complete = vi.mocked(runStructuredCompletionPrompt);
const pageText = vi.mocked(getPageText);
const TEXT = `Title: How answers pick sources\n${"Pages that answer first are quoted more often. ".repeat(10)}`;
const lessons = {
	object: {
		points: [
			{ point: "Open with the answer.", quote: "Pages that answer first are quoted more often" },
			{ point: "Buy links.", quote: "Paid links are the best way" },
		],
	},
	modelVersion: "test",
};

beforeEach(() => {
	complete.mockReset();
	pageText.mockReset();
	vi.spyOn(console, "warn").mockImplementation(() => {});
	vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
	await db.delete(libraryDocuments);
	vi.restoreAllMocks();
});

async function readOne() {
	complete.mockResolvedValue(lessons);
	await addDocument({ title: "Patent US1", text: TEXT });
	await readWaitingDocuments(10_000);
	return (await listDocuments())[0];
}

describe("reading the library", () => {
	it("keeps only the lessons the document backs up", async () => {
		const document = await readOne();
		expect(document).toMatchObject({ title: "Patent US1", status: "ready", points: 1 });
		expect(await documentPoints(document.id)).toMatchObject([{ point: "Open with the answer." }]);
	});

	it("names a link after its page", async () => {
		complete.mockResolvedValue(lessons);
		pageText.mockResolvedValue(TEXT);
		await addDocument({ url: "https://research.example/a" });
		await readWaitingDocuments(10_000);
		expect(await listDocuments()).toMatchObject([
			{ title: "How answers pick sources", url: "https://research.example/a", status: "ready" },
		]);
	});

	it("says why a document failed, and reads it again when asked", async () => {
		pageText.mockResolvedValue("");
		await addDocument({ url: "https://research.example/a" });
		await readWaitingDocuments(10_000);
		const [failed] = await listDocuments();
		expect(failed).toMatchObject({ status: "failed", failure: "unreachable" });

		complete.mockResolvedValue(lessons);
		pageText.mockResolvedValue(TEXT);
		await rereadDocument(failed.id);
		expect(await readWaitingDocuments(10_000)).toEqual({ read: 1, failed: 0 });
	});

	it("blames the model when it doesn't answer, and carries on with the next document", async () => {
		complete
			.mockRejectedValueOnce(new Error("down"))
			.mockRejectedValueOnce(new Error("down"))
			.mockResolvedValue(lessons);
		await addDocument({ title: "One", text: TEXT });
		await addDocument({ title: "Two", text: `${TEXT} More.` });
		expect(await readWaitingDocuments(10_000)).toEqual({ read: 1, failed: 1 });
		expect((await listDocuments()).find(({ title }) => title === "One")?.failure).toBe("model");
	});

	it("gives up on a document the worker stopped in the middle of", async () => {
		await addDocument({ title: "One", text: TEXT });
		await db.update(libraryDocuments).set({ status: "reading", startedAt: new Date(Date.now() - 3_600_000) });
		await readWaitingDocuments(10_000);
		expect(await listDocuments()).toMatchObject([{ status: "failed", failure: "stopped" }]);
	});

	it("refuses the same document or link twice", async () => {
		await addDocument({ title: "One", text: TEXT });
		await expect(addDocument({ title: "Copy", text: TEXT })).rejects.toThrow("One");
		await addDocument({ url: "https://research.example/a" });
		await expect(addDocument({ url: "https://research.example/a" })).rejects.toThrow("already in the library");
	});
});

describe("using the library", () => {
	let brandId: string;
	let promptId: string;

	beforeEach(async () => {
		brandId = await createBrand({ name: "Acme", website: "https://acme.example" });
		promptId = await createPrompt(brandId, { value: "best kettle" });
	});

	afterEach(async () => {
		await db.delete(brandOpportunities).where(eq(brandOpportunities.brandId, brandId));
		await deleteBrand(brandId);
	});

	it("shapes the opportunities, and tells only the admin what they rest on", async () => {
		const document = await readOne();
		await createRun(brandId, promptId, { at: new Date(Date.now() - 86_400_000).toISOString(), brandMentioned: false });
		await rebuildRollups(brandId);
		complete.mockReset();
		complete.mockResolvedValue({
			object: {
				summary: ["Openings matter."],
				risks: [],
				opportunities: [
					{ category: "creation", title: "Answer first", why: "It works.", relatedPrompts: [], notesUsed: ["note-1"] },
				],
			},
			modelVersion: "test",
		});

		const published = await publishedOpportunities(brandId);
		expect(complete.mock.calls[0][0]).toContain("note-1: Open with the answer.");
		expect(complete.mock.calls[0][0]).not.toContain("Patent US1");
		expect(published.status).toBe("ready");
		const [stored] = await db.select().from(brandOpportunities).where(eq(brandOpportunities.brandId, brandId));
		for (const clientFacing of [published, stored.report]) {
			expect(JSON.stringify(clientFacing)).not.toMatch(/Patent US1|Open with the answer|note/);
		}

		const key = "opportunity:creation:answer-first";
		expect(await opportunitySources(brandId)).toMatchObject({
			[key]: [{ point: "Open with the answer.", document: "Patent US1" }],
		});
		await removePoint((await documentPoints(document.id))[0].id);
		expect(await opportunitySources(brandId)).toEqual({ [key]: [] });
	});

	it("guides a draft without naming the document", async () => {
		const document = await readOne();
		complete.mockReset();
		complete.mockResolvedValue({
			object: { title: "Kettles", brief: { audience: "", angle: "", mustCover: [], sources: [] }, body: "A page." },
			modelVersion: "test",
		});
		const request = { title: "", format: "guide" as const, note: "" };
		await writeDraft(brandId, [promptId], request);
		expect(complete.mock.calls[0][0]).toContain("Open with the answer.");
		expect(complete.mock.calls[0][0]).not.toContain("Patent US1");

		await removeDocument(document.id);
		await writeDraft(brandId, [promptId], request);
		expect(complete.mock.calls[1][0]).not.toContain("Open with the answer.");
	});
});
