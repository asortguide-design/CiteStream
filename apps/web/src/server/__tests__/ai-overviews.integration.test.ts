import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getAiOverviewSummary } from "@/server/ai-overviews-core";
import {
	createBrand,
	createCompetitor,
	createPrompt,
	createRun,
	deleteBrand,
	rebuildRollups,
} from "@/test/integration/stats-fixtures";

const DAY_MS = 24 * 60 * 60 * 1000;
const day = (ago: number) => new Date(Date.now() - ago * DAY_MS).toISOString().slice(0, 10);
const noon = (ago: number) => `${day(ago)}T12:00:00Z`;

let brandId: string;

beforeAll(async () => {
	brandId = await createBrand({ name: "Acme" });
	await createCompetitor(brandId, "Rival");
	const prompt = await createPrompt(brandId);
	const google = { model: "google-ai-overview", provider: "dataforseo" };
	await createRun(brandId, prompt, {
		...google,
		at: noon(3),
		brandMentioned: false,
		text: "Rival",
		competitors: ["Rival"],
	});
	await createRun(brandId, prompt, { ...google, at: noon(2), brandMentioned: true, text: "Acme" });
	// Google showed no AI Overview for this one, so it has no text.
	await createRun(brandId, prompt, { ...google, at: noon(2), brandMentioned: false });
	await createRun(brandId, prompt, { at: noon(9), brandMentioned: true, text: "Acme, says ChatGPT" });
	await rebuildRollups(brandId);
});
afterAll(() => deleteBrand(brandId));

describe("getAiOverviewSummary", () => {
	it("covers only AI Overviews, starts at the first one, and counts the searches that showed one", async () => {
		const summary = await getAiOverviewSummary(brandId, { lookback: "1m", timezone: "UTC", scope: {} });
		expect(summary.totalRuns).toBe(3);
		expect(summary.overviewsShown).toBe(2);
		expect(summary.landscape.models).toEqual(["google-ai-overview"]);
		expect(summary.landscape.dates).toEqual([day(3), day(2), day(1), day(0)]);
		expect(summary.cards.visibility).toMatchObject({ value: 0.5, change: 0.5 });
		expect(summary.landscape.companies.map((company) => company.name)).toEqual(["Acme", "Rival"]);
	});
});
