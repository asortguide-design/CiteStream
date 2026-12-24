import { randomBytes } from "node:crypto";
import { releaseStalledPages, saveAutopilotSettings, writeDuePages } from "@workspace/lib/content/plan";
import { db } from "@workspace/lib/db/db";
import { brandActions, contentDrafts, plannedPages, prompts, wordpressSites } from "@workspace/lib/db/schema";
import { fetchExternal } from "@workspace/lib/fetch-external";
import { runStructuredCompletionPrompt } from "@workspace/lib/onboarding";
import { raiseSignals } from "@workspace/lib/signals";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAutopilot, queuePages, removePage, retryPage } from "@/server/autopilot-core";
import { trackCities } from "@/server/cities-core";
import { getDraft } from "@/server/content-core";
import {
	checkWordpress,
	connectWordpress,
	disconnectWordpress,
	getWordpress,
	sendToWordpress,
} from "@/server/wordpress";
import {
	createBrand,
	createCompetitor,
	createPrompt,
	createRun,
	deleteBrand,
	rebuildRollups,
} from "@/test/integration/stats-fixtures";

vi.mock("@workspace/lib/onboarding", () => ({ runStructuredCompletionPrompt: vi.fn() }));
vi.mock("@workspace/lib/website-excerpt", () => ({ getWebsiteExcerpt: async () => "" }));
vi.mock("@workspace/lib/fetch-external", () => ({ fetchExternal: vi.fn() }));
vi.mock("@/lib/job-scheduler", () => ({ createMultiplePromptJobSchedulers: vi.fn(async () => []) }));

const complete = vi.mocked(runStructuredCompletionPrompt);
const wordpress = vi.mocked(fetchExternal);
const written = {
	object: { title: "Kettles", brief: { audience: "", angle: "", mustCover: [], sources: [] }, body: "A page." },
	modelVersion: "test",
};
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

let brandId: string;
let other: string;
let questions: string[];

beforeEach(async () => {
	brandId = await createBrand({ name: "Acme", website: "https://acme.example" });
	other = await createBrand({ name: "Other", website: "https://other.example" });
	questions = [];
	for (const value of ["best kettle", "how to descale", "acme vs globex"]) {
		questions.push(await createPrompt(brandId, { value }));
	}
	complete.mockReset();
	wordpress.mockReset();
	vi.spyOn(console, "warn").mockImplementation(() => {});
	vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
	await deleteBrand(brandId);
	await deleteBrand(other);
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

const plan = (promptIds = questions) => queuePages(brandId, { promptIds, format: null, note: "" });

describe("the daily plan", () => {
	it("writes only as many pages as the day allows, in the order picked", async () => {
		complete.mockResolvedValue(written);
		await plan();
		expect(await writeDuePages(60_000)).toEqual({ written: 2, failed: 0 });

		const { waiting, written: done, startedToday } = await getAutopilot(brandId);
		expect(startedToday).toBe(2);
		expect(waiting.map((page) => [page.question, page.format, page.status])).toEqual([
			["acme vs globex", "comparison", "queued"],
		]);
		expect(done.map((page) => page.question)).toEqual(["how to descale", "best kettle"]);
		const drafts = await db.select().from(contentDrafts).where(eq(contentDrafts.brandId, brandId));
		expect(drafts.map((draft) => draft.status)).toEqual(["draft", "draft"]);
		expect(await writeDuePages(60_000)).toEqual({ written: 0, failed: 0 });
	});

	it("writes nothing while it's off", async () => {
		await plan();
		await saveAutopilotSettings(brandId, { planOn: false });
		expect(await writeDuePages(60_000)).toEqual({ written: 0, failed: 0 });
		expect(complete).not.toHaveBeenCalled();
	});

	it("gives up on a page after two tries, until it's asked again", async () => {
		complete.mockRejectedValue(new Error("no credit"));
		await plan([questions[0]]);
		expect(await writeDuePages(60_000)).toEqual({ written: 0, failed: 2 });
		const [page] = (await getAutopilot(brandId)).waiting;
		expect(page.status).toBe("failed");

		complete.mockResolvedValue(written);
		await retryPage(brandId, page.id);
		expect(await writeDuePages(60_000)).toEqual({ written: 1, failed: 0 });
	});

	it("puts back a page whose worker stopped halfway", async () => {
		await plan([questions[0]]);
		await db
			.update(plannedPages)
			.set({ status: "writing", attempts: 1, startedAt: new Date(Date.now() - 3_600_000) })
			.where(eq(plannedPages.brandId, brandId));
		await releaseStalledPages();
		expect((await getAutopilot(brandId)).waiting[0].status).toBe("queued");
	});

	it("neither repeats a question that's waiting nor takes another brand's", async () => {
		expect(await plan([questions[0]])).toEqual({ added: 1 });
		expect(await plan([questions[0]])).toEqual({ added: 0 });
		await expect(queuePages(other, { promptIds: questions, format: null, note: "" })).rejects.toThrow();
		const [page] = (await getAutopilot(brandId)).waiting;
		await removePage(other, page.id);
		expect((await getAutopilot(brandId)).waiting).toHaveLength(1);
		await removePage(brandId, page.id);
		expect((await getAutopilot(brandId)).waiting).toHaveLength(0);
	});
});

describe("signals", () => {
	/** Globex is named rarely, then nearly always, while Acme goes the other way. */
	async function overtake() {
		await createCompetitor(brandId, "Globex", ["globex.example"]);
		const runs = [];
		for (let i = 0; i < 24; i++) {
			const later = i % 2 === 0;
			runs.push(
				await createRun(brandId, questions[0], {
					at: daysAgo((later ? 1 : 8) + (i / 24) * 5),
					brandMentioned: !later,
					competitors: later ? ["Globex"] : [],
				}),
			);
		}
		await rebuildRollups(brandId);
	}

	it("puts a rival's lead on the board once", async () => {
		await overtake();
		expect(await raiseSignals(brandId)).toEqual({ raised: 1, queued: 0 });
		expect(await raiseSignals(brandId)).toEqual({ raised: 0, queued: 0 });
		const [action] = await db.select().from(brandActions).where(eq(brandActions.brandId, brandId));
		expect(action).toMatchObject({
			title: "Globex passed you on “best kettle”",
			source: "signal",
			priority: "high",
			promptIds: [questions[0]],
		});
		expect((await getAutopilot(brandId)).signals).toHaveLength(1);
	});

	it("writes the page first when asked to, tied to its action", async () => {
		await overtake();
		await saveAutopilotSettings(brandId, { signalDrafts: true, pagesPerDay: 1 });
		await plan([questions[1]]);
		expect(await raiseSignals(brandId)).toEqual({ raised: 1, queued: 1 });
		complete.mockResolvedValue(written);
		await writeDuePages(60_000);
		const [draft] = await db.select().from(contentDrafts).where(eq(contentDrafts.brandId, brandId));
		expect(draft.promptIds).toEqual([questions[0]]);
		expect(draft.actionId).not.toBeNull();
	});
});

describe("cities", () => {
	it("asks each question in each city once, beside the original", async () => {
		const input = { promptIds: [questions[0]], cities: ["Jaipur", "Delhi"], inWording: true };
		expect(await trackCities(brandId, input)).toHaveLength(2);
		expect(await trackCities(brandId, { ...input, cities: ["jaipur"] })).toHaveLength(0);
		const rows = await db.select().from(prompts).where(eq(prompts.parentId, questions[0]));
		expect(rows.map((row) => [row.city, row.value]).sort()).toEqual([
			["Delhi", "best kettle in Delhi"],
			["Jaipur", "best kettle in Jaipur"],
		]);
		await expect(trackCities(other, input)).rejects.toThrow();
	});
});

describe("wordpress", () => {
	const respond = (status: number, body: unknown) => ({ status, headers: {}, body: JSON.stringify(body) });
	const post = (status: string) => ({ id: 42, status, link: "https://acme.example/kettles/" });

	async function connect() {
		wordpress.mockResolvedValueOnce(respond(200, { id: 1, capabilities: { edit_posts: true } }));
		await connectWordpress(brandId, {
			url: "acme.example",
			username: "editor",
			password: "abcd efgh",
			postType: "posts",
		});
	}
	async function draft() {
		const [row] = await db
			.insert(contentDrafts)
			.values({ brandId, title: "Kettles", format: "guide", body: "A **page**." })
			.returning();
		return row.id;
	}

	beforeEach(() => vi.stubEnv("ELMO_ENCRYPTION_KEY", randomBytes(32).toString("base64")));

	it("keeps the password encrypted and to itself", async () => {
		await connect();
		const [row] = await db.select().from(wordpressSites).where(eq(wordpressSites.brandId, brandId));
		expect(row.encryptedPassword).not.toContain("abcd");
		expect(await getWordpress(brandId)).toEqual({
			site: { siteUrl: "https://acme.example", username: "editor", postType: "posts" },
			canConnect: true,
		});
	});

	it("sends a draft once, then updates that copy", async () => {
		await connect();
		const id = await draft();
		wordpress.mockResolvedValueOnce(respond(201, post("draft")));
		expect(await sendToWordpress(brandId, id)).toEqual({ title: "Kettles", liveUrl: null });
		expect(wordpress.mock.lastCall?.[1].json).toMatchObject({
			status: "draft",
			content: "<p>A <strong>page</strong>.</p>",
		});
		expect((await getDraft(brandId, id))?.wordpressId).toBe(42);

		wordpress.mockResolvedValue(respond(200, post("publish")));
		expect(await sendToWordpress(brandId, id)).toEqual({
			title: "Kettles",
			liveUrl: "https://acme.example/kettles/",
		});
		expect(wordpress.mock.lastCall?.[0]).toBe("https://acme.example/wp-json/wp/v2/posts/42");
		expect(wordpress.mock.lastCall?.[1].json).not.toHaveProperty("status");
	});

	it("starts a new copy when the last one was deleted there", async () => {
		await connect();
		const id = await draft();
		wordpress.mockResolvedValueOnce(respond(201, post("draft")));
		await sendToWordpress(brandId, id);
		wordpress.mockResolvedValueOnce(respond(404, { code: "rest_post_invalid_id" }));
		wordpress.mockResolvedValueOnce(respond(201, { ...post("draft"), id: 43 }));
		await sendToWordpress(brandId, id);
		expect((await getDraft(brandId, id))?.wordpressId).toBe(43);

		wordpress.mockResolvedValueOnce(respond(404, { code: "rest_post_invalid_id" }));
		await expect(checkWordpress(brandId, id)).rejects.toThrow("isn't in WordPress anymore");
		expect((await getDraft(brandId, id))?.wordpressId).toBeNull();
	});

	it("won't touch another brand's draft, and forgets everything when disconnected", async () => {
		await connect();
		const id = await draft();
		await expect(sendToWordpress(other, id)).rejects.toThrow();
		await disconnectWordpress(brandId);
		expect((await getWordpress(brandId)).site).toBeNull();
		await expect(sendToWordpress(brandId, id)).rejects.toThrow("isn't connected");
	});
});
