import { sendEmail } from "@workspace/deployment/email";
import { db } from "@workspace/lib/db/db";
import {
	brandActions,
	brands,
	competitors,
	emailPreferences,
	member,
	organization,
	prompts,
	rollupCompetitorMentions,
	rollupPromptRuns,
	user,
} from "@workspace/lib/db/schema";
import { savePreferences } from "@workspace/lib/updates/preferences";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sendUpdateEmailsJob } from "./update-emails";

vi.mock("@workspace/deployment/email", () => ({ canSendEmail: () => true, sendEmail: vi.fn() }));
vi.mock("@workspace/deployment", () => ({
	getDeployment: () => ({ mode: "local", branding: { name: "CiteStream", url: "https://app.example.com/" } }),
}));

const ID = "update-emails-test";
const PROMPT = "cccccccc-0000-4000-8000-000000000001";
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
const sent = () => vi.mocked(sendEmail).mock.calls.filter(([to]) => to === "owner@update-emails.example");

async function removeAll() {
	await db.delete(brands).where(eq(brands.id, ID));
	await db.delete(organization).where(eq(organization.id, ID));
	await db.delete(user).where(eq(user.id, ID));
}

async function cleanUp() {
	await db.delete(rollupCompetitorMentions).where(eq(rollupCompetitorMentions.brandId, ID));
	await db.delete(rollupPromptRuns).where(eq(rollupPromptRuns.brandId, ID));
	await db.delete(competitors).where(eq(competitors.brandId, ID));
	await db.delete(prompts).where(eq(prompts.brandId, ID));
	await removeAll();
}

const key = (bucket: Date) => ({
	brandId: ID,
	bucket,
	promptId: PROMPT,
	model: "chatgpt",
	provider: "",
	webSearchEnabled: true,
	positiveRuns: 0,
	neutralRuns: 0,
	negativeRuns: 0,
	mixedRuns: 0,
	positionSum: 0,
	positionedRuns: 0,
});

beforeEach(async () => {
	vi.mocked(sendEmail).mockReset();
	await cleanUp();
	await db.insert(user).values({ id: ID, name: "Owner", email: "owner@update-emails.example" });
	await db.insert(organization).values({ id: ID, name: "Org", slug: ID, createdAt: new Date() });
	await db.insert(member).values({ id: ID, organizationId: ID, userId: ID, createdAt: new Date() });
	await db.insert(brands).values({
		id: ID,
		name: "Glow",
		website: "https://glow.example",
		organizationId: ID,
		onboarded: true,
	});
	await db.insert(prompts).values({ id: PROMPT, brandId: ID, value: "best clinic?" });
	await db.insert(competitors).values({ brandId: ID, name: "DermaBay" });
	const counts = { competitorRuns: 0, competitorMentions: 0, noMentionRuns: 0, fanoutRuns: 0, fanoutQueries: 0 };
	await db.insert(rollupPromptRuns).values([
		{
			...key(daysAgo(10)),
			...counts,
			runs: 100,
			brandMentionedRuns: 60,
			firstRunAt: daysAgo(10),
			lastRunAt: daysAgo(10),
		},
		{ ...key(daysAgo(2)), ...counts, runs: 100, brandMentionedRuns: 30, firstRunAt: daysAgo(2), lastRunAt: daysAgo(2) },
	]);
	await db.insert(rollupCompetitorMentions).values([
		{ ...key(daysAgo(2)), competitorName: "DermaBay", runs: 50 },
		{ ...key(daysAgo(2)), competitorName: "Not Tracked", runs: 90 },
	]);
	await db.insert(emailPreferences).values({ userId: ID, createdAt: daysAgo(8) });
});

afterAll(cleanUp);

const raiseSignal = () =>
	db.insert(brandActions).values({
		brandId: ID,
		title: "DermaBay passed you",
		category: "creation",
		source: "signal",
		priority: "high",
	});

describe("update emails", () => {
	it("sends last week's figures once, however often it runs", async () => {
		await sendUpdateEmailsJob();
		await sendUpdateEmailsJob();
		expect(sent()).toHaveLength(1);
		const [, content] = sent()[0];
		expect(content.subject).toBe("AI names DermaBay more often than Glow");
		expect(content.text).toContain("Named in 30% of 100 AI answers, down from 60% the week before.");
		expect(content.text).toContain(`https://app.example.com/app/org/${ID}/brand/${ID}`);
	});

	it("tries again after a failed send", async () => {
		vi.mocked(sendEmail).mockRejectedValueOnce(new Error("provider down"));
		await sendUpdateEmailsJob();
		await sendUpdateEmailsJob();
		expect(sent()).toHaveLength(2);
	});

	it("makes someone new wait for the next Monday", async () => {
		await db.update(emailPreferences).set({ createdAt: new Date() }).where(eq(emailPreferences.userId, ID));
		await sendUpdateEmailsJob();
		expect(sent()).toHaveLength(0);
	});

	it("tells about a rival once, and says nothing to someone who switched both off", async () => {
		await db.update(emailPreferences).set({ weeklySentAt: new Date() }).where(eq(emailPreferences.userId, ID));
		await raiseSignal();
		await sendUpdateEmailsJob();
		await raiseSignal();
		await sendUpdateEmailsJob();
		expect(sent().map(([, content]) => content.subject)).toEqual(["Glow: DermaBay passed you"]);

		const [{ token }] = await db.select().from(emailPreferences).where(eq(emailPreferences.userId, ID));
		await savePreferences(token, { weekly: false, rivalAlerts: false });
		await db
			.update(emailPreferences)
			.set({ weeklySentAt: null, alertedAt: null })
			.where(eq(emailPreferences.userId, ID));
		await sendUpdateEmailsJob();
		expect(sent()).toHaveLength(1);
	});
});
