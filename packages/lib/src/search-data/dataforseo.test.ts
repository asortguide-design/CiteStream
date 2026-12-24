import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchBacklinks, fetchKeywords, SearchDataError } from "./dataforseo";
import { searchDataSchema } from "./types";

const NOW = new Date("2026-12-24T00:00:00Z");
const fetchMock = vi.fn();
type Reply = { code?: number; message?: string; result?: unknown };

function answerWith(replies: Record<string, Reply>) {
	fetchMock.mockImplementation(async (url: string, init: { body: string }) => {
		const lost = init.body.includes('"lost"') ? "lost:" : "";
		const path = `${lost}${url.replace("https://api.dataforseo.com/v3/", "")}`;
		const { code = 20_000, message = "Ok.", result } = replies[path] ?? { result: null };
		return Response.json({
			status_code: 20_000,
			tasks: [{ status_code: code, status_message: message, result: result === null ? null : [result] }],
		});
	});
}
const bodyOf = (path: string) =>
	JSON.parse(fetchMock.mock.calls.find(([url]) => String(url).endsWith(path))?.[1].body ?? "[]")[0];

beforeEach(() => {
	vi.stubGlobal("fetch", fetchMock);
	vi.stubEnv("DATAFORSEO_LOGIN", "login");
	vi.stubEnv("DATAFORSEO_PASSWORD", "password");
});
afterEach(() => {
	fetchMock.mockReset();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

const RANKED = "dataforseo_labs/google/ranked_keywords/live";
const HISTORY = "dataforseo_labs/google/historical_rank_overview/live";
const request = { domain: "acme.example", country: "IN", language: "en", withHistory: true, now: NOW };
const item = (keyword: string, rank: number) => ({
	keyword_data: {
		keyword,
		keyword_info: { search_volume: 900, cpc: 0.4 },
		keyword_properties: { keyword_difficulty: 12 },
		search_intent_info: { main_intent: "commercial" },
	},
	ranked_serp_element: { serp_item: { type: "organic", rank_group: rank, url: "https://acme.example/a", etv: 30.5 } },
});

describe("fetchKeywords", () => {
	it("reads rankings and the past year for the brand's country", async () => {
		answerWith({
			[RANKED]: {
				result: {
					total_count: 3,
					metrics: { organic: { pos_1: 1, pos_2_3: 1, pos_4_10: 2, etv: 61.2, count: 9 } },
					items: [item("shoes", 7), item("shoes", 4), item("boots", 12)],
				},
			},
			[HISTORY]: {
				result: { items: [{ year: 2026, month: 3, metrics: { organic: { pos_1: 1, pos_4_10: 4, count: 20 } } }] },
			},
		});
		const data = await fetchKeywords(request);
		expect(searchDataSchema.safeParse(data).success).toBe(true);
		expect(data).toMatchObject({ total: 9, topThree: 2, topTen: 4, visits: 61 });
		expect(data.keywords.map((row) => [row.keyword, row.position])).toEqual([
			["shoes", 4],
			["boots", 12],
		]);
		expect(data.history).toEqual([{ month: "2026-03", total: 20, topTen: 5, visits: 0 }]);
		expect(bodyOf(RANKED)).toMatchObject({ target: "acme.example", location_code: 2356, language_code: "en" });
	});

	it("doesn't pay for the past year again", async () => {
		answerWith({});
		const data = await fetchKeywords({ ...request, withHistory: false });
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(data).toMatchObject({ total: 0, keywords: [], history: [] });
	});

	it.each([
		[40_100, "wrong_credentials"],
		[40_210, "no_balance"],
		[40_204, "no_subscription"],
		[50_000, "unreachable"],
		[40_501, "unknown"],
	])("names the problem behind %i", async (code, problem) => {
		answerWith({ [RANKED]: { code, message: "no", result: null } });
		const error = await fetchKeywords({ ...request, withHistory: false }).catch((caught) => caught);
		expect(error).toBeInstanceOf(SearchDataError);
		expect(error.problem).toBe(problem);
	});

	it("reports a dropped connection as unreachable", async () => {
		fetchMock.mockRejectedValue(new TypeError("fetch failed"));
		await expect(fetchKeywords(request)).rejects.toMatchObject({ problem: "unreachable" });
	});
});

describe("fetchBacklinks", () => {
	const link = (domain: string) => ({
		url_from: `https://${domain}/post`,
		domain_from: `www.${domain}`,
		page_from_title: "Post",
		url_to: "https://acme.example/",
		anchor: null,
		dofollow: true,
		page_from_rank: 31,
		is_new: domain === "new.example",
		first_seen: "2026-11-02 04:10:00 +00:00",
		last_seen: null,
	});

	it("puts live and lost links, sites, anchors and months together", async () => {
		answerWith({
			"backlinks/summary/live": { result: { rank: 21, backlinks: 50, referring_domains: 3 } },
			"backlinks/backlinks/live": { result: { items: [link("new.example"), link("old.example")] } },
			"lost:backlinks/backlinks/live": { result: { items: [link("gone.example")] } },
			"backlinks/referring_domains/live": {
				result: {
					items: [
						{ domain: "www.old.example", rank: 30, backlinks: 2 },
						{ domain: "old.example", rank: 30, backlinks: 3 },
					],
				},
			},
			"backlinks/anchors/live": { result: { items: [{ anchor: "Acme", backlinks: 9, referring_domains: 2 }] } },
			"backlinks/timeseries_new_lost_summary/live": {
				result: { items: [{ date: "2026-11-01 00:00:00 +00:00", new_backlinks: 4, lost_backlinks: 1 }] },
			},
		});
		const data = await fetchBacklinks({ domain: "acme.example", now: NOW });
		expect(searchDataSchema.safeParse(data).success).toBe(true);
		expect(data).toMatchObject({ total: 50, domains: 3, strength: 21 });
		expect(data.links.map((row) => [row.domain, row.state, row.firstSeen])).toEqual([
			["new.example", "new", "2026-11-02"],
			["old.example", "live", "2026-11-02"],
			["gone.example", "lost", "2026-11-02"],
		]);
		expect(data.referringDomains).toEqual([{ domain: "old.example", links: 5, strength: 30, firstSeen: null }]);
		expect(data.months).toEqual([{ month: "2026-11", gained: 4, lost: 1 }]);
	});

	it("stops after one request when the account has no backlinks plan", async () => {
		answerWith({ "backlinks/summary/live": { code: 40_204, message: "Access denied", result: null } });
		await expect(fetchBacklinks({ domain: "acme.example", now: NOW })).rejects.toMatchObject({
			problem: "no_subscription",
		});
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});
