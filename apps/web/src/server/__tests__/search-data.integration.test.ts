import { generateKeyPairSync } from "node:crypto";
import { db } from "@workspace/lib/db/db";
import { competitors, searchSettings, searchSnapshots } from "@workspace/lib/db/schema";
import type { BacklinkData, KeywordData, RankedKeyword } from "@workspace/lib/search-data/types";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GoogleApiError } from "@/server/google-api";
import { checkSearch, getBacklinksPage, getKeywordsPage, importSearch } from "@/server/search-data";
import { connectConsole, disconnectConsole, getSearchSources, setSearchSource } from "@/server/search-settings";
import { createBrand, deleteBrand } from "@/test/integration/stats-fixtures";

const provider = vi.hoisted(() => ({ canCheckSearch: vi.fn(), fetchKeywords: vi.fn(), fetchBacklinks: vi.fn() }));
vi.mock("@workspace/lib/search-data", async (original) => ({
	...(await original<typeof import("@workspace/lib/search-data")>()),
	...provider,
}));

const google = vi.hoisted(() => ({
	findProperty: vi.fn(),
	fetchConsoleKeywords: vi.fn(),
	siteProofs: vi.fn(),
	claimSite: vi.fn(),
}));
vi.mock("@/server/search-console", () => google);

const KEY_FILE = JSON.stringify({
	type: "service_account",
	client_email: "reader@demo.iam.gserviceaccount.com",
	private_key: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }),
});

let brandId: string;
let otherBrandId: string;

const ranked = (keyword: string, position: number): RankedKeyword => ({
	keyword,
	position,
	volume: 100,
	difficulty: null,
	intent: null,
	cpc: null,
	url: "https://acme.example/a",
	visits: null,
	clicks: null,
	impressions: null,
});
const keywords = (...rows: RankedKeyword[]): KeywordData => ({
	version: 1,
	kind: "keywords",
	total: rows.length,
	topThree: 0,
	topTen: rows.length,
	visits: null,
	keywords: rows,
	history: [],
});
const backlinks = (...domains: string[]): BacklinkData => ({
	version: 1,
	kind: "backlinks",
	total: domains.length,
	domains: domains.length,
	strength: null,
	links: [],
	referringDomains: domains.map((domain) => ({ domain, links: 1, strength: null, firstSeen: null })),
	anchors: [],
	months: [],
});

beforeAll(async () => {
	brandId = await createBrand();
	otherBrandId = await createBrand();
	await db.insert(competitors).values({ brandId, name: "Rival", domains: ["www.rival.example"] });
});
afterAll(async () => {
	await deleteBrand(brandId);
	await deleteBrand(otherBrandId);
});
beforeEach(async () => {
	vi.clearAllMocks();
	provider.canCheckSearch.mockReturnValue(true);
	vi.stubEnv("ELMO_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
	google.findProperty.mockResolvedValue("sc-domain:acme.example");
	await db.delete(searchSnapshots).where(eq(searchSnapshots.brandId, brandId));
	await db.delete(searchSettings).where(eq(searchSettings.brandId, brandId));
	await setSearchSource(brandId, "dataforseo", true);
});

describe("search data", () => {
	it("starts empty, on the brand's own site", async () => {
		const page = await getKeywordsPage(brandId);
		expect(page).toMatchObject({ data: null, site: { isBrand: true }, checks: [] });
		expect(page.sites.map((site) => site.domain)).toContain("rival.example");
	});

	it("compares an import with the one before it", async () => {
		await importSearch(brandId, keywords(ranked("a", 9), ranked("b", 2)));
		await importSearch(brandId, keywords(ranked("a", 4), ranked("c", 6)));
		const { data, checks } = await getKeywordsPage(brandId);
		expect(checks).toHaveLength(2);
		expect(data?.movement).toEqual({ up: 1, down: 0, entered: 1, left: 1 });
		expect(data?.history).toHaveLength(1);
		expect(await getKeywordsPage(otherBrandId)).toMatchObject({ data: null });
	});

	it("never mixes a paid check with a file", async () => {
		await importSearch(brandId, keywords(ranked("a", 9)));
		provider.fetchKeywords.mockResolvedValue(keywords(ranked("a", 4)));
		await checkSearch(brandId, "keywords", "dataforseo");
		const from = async (provider: "search_console" | "dataforseo") => {
			const { source, checks, data } = await getKeywordsPage(brandId, { from: provider });
			return { source, checks: checks.length, position: data?.rows[0].position, movement: data?.movement };
		};
		expect(await from("dataforseo")).toEqual({ source: "dataforseo", checks: 1, position: 4, movement: null });
		expect(await from("search_console")).toEqual({ source: "import", checks: 1, position: 9, movement: null });
	});

	it("pays once a day, per site", async () => {
		provider.fetchKeywords.mockResolvedValue(keywords(ranked("a", 4)));
		await checkSearch(brandId, "keywords", "dataforseo");
		await expect(checkSearch(brandId, "keywords", "dataforseo")).rejects.toThrow("last 24 hours");
		await checkSearch(brandId, "keywords", "dataforseo", "rival.example");
		expect(provider.fetchKeywords).toHaveBeenCalledTimes(2);
	});

	it("never checks a site the brand doesn't track", async () => {
		await expect(checkSearch(brandId, "backlinks", "dataforseo", "stranger.example")).rejects.toThrow("isn't yours");
		await expect(checkSearch(otherBrandId, "backlinks", "dataforseo", "rival.example")).rejects.toThrow("isn't yours");
		expect(provider.fetchBacklinks).not.toHaveBeenCalled();
	});

	it("asks for a login before anything else", async () => {
		provider.canCheckSearch.mockReturnValue(false);
		await expect(checkSearch(brandId, "keywords", "dataforseo")).rejects.toThrow("DATAFORSEO_LOGIN");
	});

	it("sets a rival's rankings against the brand's own", async () => {
		await importSearch(brandId, keywords(ranked("a", 9)));
		await importSearch(brandId, keywords(ranked("a", 2), ranked("b", 3)), "rival.example");
		const { data } = await getKeywordsPage(brandId, { site: "rival.example" });
		expect(data?.rows.map((row) => row.ownPosition)).toEqual([9, null]);
	});

	it("marks linking sites that weren't there before", async () => {
		await importSearch(brandId, backlinks("one.example"));
		await importSearch(brandId, backlinks("one.example", "two.example"));
		const { data } = await getBacklinksPage(brandId);
		expect(data?.newDomains).toBe(1);
		expect(data?.referringDomains.filter((site) => site.isNew).map((site) => site.domain)).toEqual(["two.example"]);
		expect(data?.gaps).toEqual([]);
	});
});

describe("data sources", () => {
	it("starts with only the free one on, so nothing is paid for unasked", async () => {
		expect((await getSearchSources(otherBrandId)).on).toEqual({ search_console: true, dataforseo: false });
		await expect(checkSearch(otherBrandId, "keywords", "dataforseo")).rejects.toThrow("is off");
		expect(provider.fetchKeywords).not.toHaveBeenCalled();
	});

	it("shows only what is on, and brings it back when turned on again", async () => {
		await importSearch(brandId, keywords(ranked("a", 9)));
		await setSearchSource(brandId, "search_console", false);
		expect(await getKeywordsPage(brandId, { from: "search_console" })).toMatchObject({
			provider: "dataforseo",
			data: null,
		});
		await setSearchSource(brandId, "dataforseo", false);
		expect(await getKeywordsPage(brandId)).toMatchObject({ providers: [], provider: null, checks: [], data: null });
		await setSearchSource(brandId, "search_console", true);
		expect(await getKeywordsPage(brandId)).toMatchObject({ provider: "search_console", data: { total: 1 } });
	});

	it("opens on the source that has something to show", async () => {
		provider.fetchKeywords.mockResolvedValue(keywords(ranked("a", 4)));
		await checkSearch(brandId, "keywords", "dataforseo");
		expect(await getKeywordsPage(brandId)).toMatchObject({ provider: "dataforseo" });
	});

	it("connects Search Console, checks the brand's own keywords, and forgets the key", async () => {
		await connectConsole(brandId, KEY_FILE);
		const sources = await getSearchSources(brandId);
		expect(sources.console).toEqual({
			propertyUrl: "sc-domain:acme.example",
			accountEmail: "reader@demo.iam.gserviceaccount.com",
		});
		expect(JSON.stringify(sources)).not.toContain("PRIVATE KEY");
		const [row] = await db.select().from(searchSettings).where(eq(searchSettings.brandId, brandId));
		expect(row.encryptedCredentials).not.toContain("PRIVATE KEY");

		google.fetchConsoleKeywords.mockResolvedValue(keywords(ranked("a", 4)));
		await checkSearch(brandId, "keywords", "search_console");
		expect(google.fetchConsoleKeywords.mock.calls[0][0].email).toBe("reader@demo.iam.gserviceaccount.com");
		expect(await getKeywordsPage(brandId)).toMatchObject({ source: "search_console", canCheck: true });
		await expect(checkSearch(brandId, "keywords", "search_console", "rival.example")).rejects.toThrow("own site");
		await expect(checkSearch(brandId, "backlinks", "search_console")).rejects.toThrow("own site");

		await disconnectConsole(brandId);
		expect((await getSearchSources(brandId)).console).toBeNull();
		await expect(checkSearch(brandId, "keywords", "search_console")).rejects.toThrow("isn't connected");
	});

	it("offers proofs to an account without access, then connects once Google finds one", async () => {
		const proofs = { domain: "acme.example", homepage: "https://acme.example/", record: "r", tag: "t" };
		google.findProperty.mockRejectedValue(new GoogleApiError("no_access"));
		google.siteProofs.mockResolvedValue(proofs);
		await expect(connectConsole(brandId, KEY_FILE)).resolves.toEqual({ connected: false, proofs });
		expect((await getSearchSources(brandId)).console).toBeNull();

		google.claimSite.mockRejectedValueOnce(new GoogleApiError("bad_property"));
		await expect(connectConsole(brandId, KEY_FILE, "DNS_TXT")).rejects.toThrow("can't see it yet");
		expect((await getSearchSources(brandId)).console).toBeNull();

		google.claimSite.mockResolvedValue(undefined);
		google.findProperty
			.mockRejectedValueOnce(new GoogleApiError("no_access"))
			.mockResolvedValueOnce("sc-domain:acme.example");
		await expect(connectConsole(brandId, KEY_FILE, "DNS_TXT")).resolves.toEqual({ connected: true });
		expect((await getSearchSources(brandId)).console?.propertyUrl).toBe("sc-domain:acme.example");
	});

	it("names the API to turn on when Google refuses to hand out proofs", async () => {
		google.findProperty.mockRejectedValue(new GoogleApiError("no_access"));
		google.siteProofs.mockRejectedValue(new GoogleApiError("api_disabled"));
		await expect(connectConsole(brandId, KEY_FILE)).rejects.toThrow("Site Verification API");
	});
});
