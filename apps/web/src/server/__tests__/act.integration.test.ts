import { randomUUID } from "node:crypto";
import { db } from "@workspace/lib/db/db";
import { brandActions, brandFacts, member, user } from "@workspace/lib/db/schema";
import { runStructuredCompletionPrompt } from "@workspace/lib/onboarding";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
	type ActionFields,
	addFinding,
	createAction,
	deleteAction,
	loadActionKeys,
	loadBoard,
	moveAction,
	updateAction,
} from "@/server/actions-core";
import {
	createBlankDraft,
	type DraftInput,
	deleteDraft,
	generateDraft,
	getDraft,
	listDrafts,
	saveDraft,
	setDraftStatus,
} from "@/server/content-core";
import {
	addTarget,
	deleteTarget,
	draftPitch,
	listPagesToWin,
	listTargets,
	setTargetStatus,
	updateTarget,
} from "@/server/outreach-core";
import {
	createBrand,
	createCitation,
	createCompetitor,
	createPrompt,
	createRun,
	deleteBrand,
	rebuildRollups,
} from "@/test/integration/stats-fixtures";

vi.mock("@workspace/lib/onboarding", () => ({ runStructuredCompletionPrompt: vi.fn() }));
vi.mock("@workspace/lib/website-excerpt", () => ({ getWebsiteExcerpt: async () => "" }));

const complete = vi.mocked(runStructuredCompletionPrompt);
const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();

let ours: string;
let theirs: string;
let prompt: string;
let theirPrompt: string;
const people = { teammate: `user-${randomUUID()}`, stranger: `user-${randomUUID()}` };

async function addPerson(id: string, organizationId: string) {
	const now = new Date();
	await db.insert(user).values({ id, name: id, email: `${id}@people.example`, createdAt: now, updatedAt: now });
	await db.insert(member).values({ id: randomUUID(), userId: id, organizationId, role: "member", createdAt: now });
}

beforeAll(async () => {
	ours = await createBrand({ name: "Acme", website: "https://acme.example" });
	theirs = await createBrand({ name: "Other", website: "https://other.example" });
	await createCompetitor(ours, "Globex", ["globex.example"]);
	prompt = await createPrompt(ours, { value: "best kettle" });
	theirPrompt = await createPrompt(theirs, { value: "their secret question" });
	await addPerson(people.teammate, ours);
	await addPerson(people.stranger, theirs);

	// 40 answers before day 20 naming Acme in a quarter, then 40 after it naming Acme in three quarters.
	for (let i = 0; i < 80; i++) {
		const later = i >= 40;
		const named = i % 4 < (later ? 3 : 1);
		const run = await createRun(ours, prompt, {
			at: daysAgo(later ? 10 : 25),
			brandMentioned: named,
			competitors: ["Globex"],
			text: "Globex is popular.",
		});
		await createCitation(run, "https://review.example/kettles", { title: "Kettles, ranked" });
		if (i % 2) await createCitation(run, "https://globex.example/kettle", { index: 2 });
		if (i % 5 === 0) await createCitation(run, "https://en.wikipedia.org/wiki/Kettle", { index: 3 });
	}
	await rebuildRollups(ours);
});

afterAll(async () => {
	for (const id of Object.values(people)) await db.delete(user).where(eq(user.id, id));
	await deleteBrand(ours);
	await deleteBrand(theirs);
});

beforeEach(() => complete.mockReset());

const fields = (over: Partial<ActionFields> = {}): ActionFields => ({
	title: "Write a kettle guide",
	detail: "",
	category: "creation",
	priority: "medium",
	assigneeId: null,
	dueOn: null,
	promptIds: [prompt],
	...over,
});

const finding = (sourceKey: string) => ({
	title: "Fix it",
	category: "technical" as const,
	source: "site-health" as const,
	sourceKey,
});

const actionOf = async (brandId: string, id: string) =>
	(await loadBoard(brandId)).actions.find((action) => action.id === id);

describe("action board", () => {
	it("adds a finding once, and lets another brand add the same one", async () => {
		const first = await addFinding(ours, finding("same"));
		const again = await addFinding(ours, finding("same"));
		const other = await addFinding(theirs, finding("same"));
		expect(first.created).toBe(true);
		expect(again).toEqual({ id: first.id, created: false });
		expect(other.created).toBe(true);
		expect((await loadActionKeys(ours)).same).toEqual({ id: first.id, status: "todo" });
	});

	it("records the 30 days before work started, and measures from when it finished", async () => {
		const { id } = await createAction(ours, fields());
		await moveAction(ours, id, "doing", new Date(daysAgo(20)));
		expect(await actionOf(ours, id)).toMatchObject({ baselineVisibility: 0.25, baselineRuns: 40, lift: null });
		await moveAction(ours, id, "done", new Date(daysAgo(18)));
		expect((await actionOf(ours, id))?.lift).toMatchObject({
			kind: "measured",
			before: 0.25,
			since: 0.75,
			answers: 40,
			direction: "up",
		});
	});

	it("measures the baseline again when the linked prompts change after work started", async () => {
		const { id } = await createAction(ours, fields({ promptIds: [] }));
		await moveAction(ours, id, "doing", new Date(daysAgo(20)));
		expect(await actionOf(ours, id)).toMatchObject({ baselineVisibility: null, baselineRuns: 0 });
		await updateAction(ours, id, fields());
		expect(await actionOf(ours, id)).toMatchObject({ baselineVisibility: 0.25, baselineRuns: 40 });
	});

	it("drops another brand's prompts and refuses another workspace's people", async () => {
		const { id } = await createAction(ours, fields({ promptIds: [theirPrompt, prompt] }));
		expect((await actionOf(ours, id))?.promptIds).toEqual([prompt]);
		await expect(createAction(ours, fields({ assigneeId: people.stranger }))).rejects.toThrow();
		await expect(updateAction(ours, id, fields({ assigneeId: people.stranger }))).rejects.toThrow();
		await updateAction(ours, id, fields({ assigneeId: people.teammate }));
		expect((await actionOf(ours, id))?.assigneeId).toBe(people.teammate);
	});

	it("can't be reached through another brand", async () => {
		const { id } = await createAction(ours, fields());
		await expect(moveAction(theirs, id, "done")).rejects.toThrow();
		await expect(updateAction(theirs, id, fields({ title: "Taken" }))).rejects.toThrow();
		await deleteAction(theirs, id);
		expect(await actionOf(ours, id)).toMatchObject({ title: "Write a kettle guide", status: "todo" });
		expect(await actionOf(theirs, id)).toBeUndefined();
	});
});

describe("content drafts", () => {
	const input = (over: Partial<DraftInput> = {}): DraftInput => ({
		title: "Kettles",
		format: "guide",
		promptIds: [prompt],
		note: "",
		...over,
	});

	it("refuses a save made against an older version, and leaves the newer text in place", async () => {
		const { id } = await createBlankDraft(ours, input());
		const opened = (await getDraft(ours, id))?.version ?? "";
		const first = await saveDraft(ours, id, { title: "Kettles", body: "First" }, opened);
		expect(first.saved).toBe(true);
		expect(await saveDraft(ours, id, { title: "Kettles", body: "Stale" }, opened)).toEqual({ saved: false });
		expect((await getDraft(ours, id))?.body).toBe("First");
		await saveDraft(ours, id, { title: "Kettles", body: "Chosen" }, null);
		expect((await getDraft(ours, id))?.body).toBe("Chosen");
	});

	it("isn't thrown off by a status change made while writing", async () => {
		const { id } = await createBlankDraft(ours, input());
		const opened = (await getDraft(ours, id))?.version ?? "";
		await setDraftStatus(ours, id, "review");
		expect(await saveDraft(ours, id, { title: "Kettles", body: "Text" }, opened)).toMatchObject({ saved: true });
	});

	it("shows how often a published address is cited, however it was typed", async () => {
		const { id } = await createBlankDraft(ours, input());
		await setDraftStatus(ours, id, "published", "https://www.review.example/kettles/");
		expect((await getDraft(ours, id))?.citations).toEqual({ recent: 80, total: 80 });
	});

	it("can't be reached through another brand", async () => {
		const { id } = await createBlankDraft(ours, input({ promptIds: [theirPrompt] }));
		expect((await getDraft(ours, id))?.promptIds).toEqual([]);
		expect(await getDraft(theirs, id)).toBeNull();
		await expect(saveDraft(theirs, id, { title: "x", body: "x" }, null)).rejects.toThrow();
		await expect(setDraftStatus(theirs, id, "published", "https://x.example")).rejects.toThrow();
		await deleteDraft(theirs, id);
		expect(await getDraft(ours, id)).not.toBeNull();
		expect((await listDrafts(theirs)).map((draft) => draft.id)).not.toContain(id);
	});

	it("doesn't link to another brand's action", async () => {
		const action = await createAction(theirs, fields({ title: "Private plan", promptIds: [] }));
		const { id } = await createBlankDraft(ours, input({ actionId: action.id }));
		expect((await getDraft(ours, id))?.action).toBeNull();
	});

	it("grounds a generated draft in this brand's facts and today's answers only", async () => {
		await db.insert(brandFacts).values([
			{ brandId: ours, topic: "Price", statement: "Costs $49" },
			{ brandId: theirs, topic: "Price", statement: "Their private price" },
		]);
		complete.mockResolvedValue({
			object: {
				title: "Choosing a Kettle",
				brief: { audience: "a", angle: "b", mustCover: [], sources: [] },
				body: "It costs $49.",
			},
			modelVersion: "test-model",
		});
		const { id } = await generateDraft(ours, input({ promptIds: [prompt, theirPrompt] }));
		const sent = complete.mock.calls[0][0];
		expect(sent).toContain("Costs $49");
		expect(sent).toContain("best kettle");
		expect(sent).toContain("https://review.example/kettles");
		expect(sent).not.toContain("Their private price");
		expect(sent).not.toContain("their secret question");
		expect(await getDraft(ours, id)).toMatchObject({ title: "Choosing a Kettle", model: "test-model" });
	});

	it("saves nothing when the model's answer is unusable", async () => {
		complete.mockResolvedValue({ object: { nonsense: true }, modelVersion: undefined } as never);
		const before = (await listDrafts(ours)).length;
		await expect(generateDraft(ours, input())).rejects.toThrow();
		expect(await listDrafts(ours)).toHaveLength(before);
	});
});

describe("outreach", () => {
	const page = { url: "https://www.review.example/kettles/", title: "Kettles, ranked" };
	const blank = { contactName: null, contactEmail: null, notes: "", pitchSubject: null, pitchBody: null };

	it("lists third-party pages only, counting answers that name a rival and not the brand", async () => {
		expect(await listPagesToWin(ours)).toMatchObject([
			{ url: "https://review.example/kettles", answers: 80, missed: 40, named: 40, rivals: ["Globex"] },
		]);
		expect(await listPagesToWin(theirs)).toEqual([]);
	});

	it("won't take a rival's page, the brand's own or an encyclopedia's", async () => {
		for (const url of [
			"https://globex.example/kettle",
			"https://acme.example/",
			"https://en.wikipedia.org/wiki/Kettle",
		]) {
			await expect(addTarget(ours, { url, title: null })).rejects.toThrow();
		}
	});

	it("adds a page once, notes when it was contacted, and finds its answers", async () => {
		const { id, created } = await addTarget(ours, page);
		expect(created).toBe(true);
		expect(await addTarget(ours, page)).toEqual({ id, created: false });
		const contactedAt = new Date(daysAgo(1));
		await setTargetStatus(ours, id, "contacted", contactedAt);
		await setTargetStatus(ours, id, "won");
		const [target] = await listTargets(ours);
		expect(target).toMatchObject({ status: "won", lastContactedAt: contactedAt });
		expect(target.standing).toMatchObject({ kind: "too-early", before: 0.5 });
	});

	it("can't be reached through another brand", async () => {
		const { id } = await addTarget(ours, page);
		await expect(setTargetStatus(theirs, id, "declined")).rejects.toThrow();
		await expect(updateTarget(theirs, id, blank)).rejects.toThrow();
		await expect(draftPitch(theirs, id, { sender: "x", contactName: null, notes: "" })).rejects.toThrow();
		await deleteTarget(theirs, id);
		expect(await listTargets(theirs)).toEqual([]);
		expect(await listTargets(ours)).toHaveLength(1);
		expect(complete).not.toHaveBeenCalled();
	});

	it("rejects a pitch that offers something for coverage, and takes a clean retry", async () => {
		const { id } = await addTarget(ours, page);
		const context = { sender: "Sam", contactName: null, notes: "" };
		const bribe = { subject: "Kettle", body: "We can send free samples in exchange for a review." };
		const plain = { subject: "Kettle", body: "I work at Acme. Would you consider our kettle?" };
		complete.mockResolvedValueOnce({ object: bribe }).mockResolvedValueOnce({ object: plain });
		expect(await draftPitch(ours, id, context)).toEqual(plain);
		complete.mockResolvedValue({ object: bribe });
		await expect(draftPitch(ours, id, context)).rejects.toThrow();
	});
});

it("deletes only the action asked for", async () => {
	const { id } = await createAction(ours, fields());
	const before = await db.$count(brandActions, eq(brandActions.brandId, ours));
	await deleteAction(ours, id);
	expect(await db.$count(brandActions, eq(brandActions.brandId, ours))).toBe(before - 1);
});
