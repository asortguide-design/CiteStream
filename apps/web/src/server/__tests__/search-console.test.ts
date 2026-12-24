import { generateKeyPairSync } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { claimSite, fetchAiVisits, fetchConsoleKeywords, findProperty, siteProofs } from "@/server/search-console";

const { privateKey } = generateKeyPairSync("rsa", {
	modulusLength: 2048,
	privateKeyEncoding: { type: "pkcs8", format: "pem" },
	publicKeyEncoding: { type: "spki", format: "pem" },
});
const account = { email: "reader@demo.iam.gserviceaccount.com", privateKey };

interface Asked {
	startDate: string;
	endDate: string;
	dimensions: string[];
	scope?: string;
}

let server: Server;
let endpoints: { tokenUrl: string; dataUrl: string };
let asked: { url: string; body: Asked }[];
let scope: string;
let sites: { siteUrl: string; permissionLevel: string }[];
let report: (body: Asked) => unknown[];
let published: boolean;
let added: string[];

function answerVerification(url: string, text: string, response: ServerResponse) {
	if (url.endsWith("/token")) {
		const { site: target, verificationMethod } = JSON.parse(text);
		response.end(JSON.stringify({ token: `${verificationMethod} ${target.type} ${target.identifier}` }));
		return;
	}
	response.statusCode = published ? 200 : 400;
	response.end(JSON.stringify(published ? { id: "x" } : { error: { message: "token could not be found" } }));
}

function answerSites(request: IncomingMessage, response: ServerResponse) {
	if (request.method === "PUT") {
		added.push(`${decodeURIComponent(request.url ?? "")} ${scope}`);
		response.statusCode = 204;
		response.end();
		return;
	}
	response.end(JSON.stringify(sites.length > 0 ? { siteEntry: sites } : {}));
}

beforeEach(async () => {
	asked = [];
	sites = [];
	report = () => [];
	published = true;
	added = [];
	server = createServer(async (request, response) => {
		let text = "";
		for await (const chunk of request) text += chunk;
		response.setHeader("Content-Type", "application/json");
		if (request.url === "/token") {
			const claims = new URLSearchParams(text).get("assertion")?.split(".")[1] ?? "";
			scope = JSON.parse(Buffer.from(claims, "base64url").toString()).scope;
			response.end(JSON.stringify({ access_token: "tok" }));
		} else if (request.url?.startsWith("/siteVerification/")) {
			answerVerification(request.url, text, response);
		} else if (request.url?.startsWith("/webmasters/v3/sites") && request.method !== "POST") {
			answerSites(request, response);
		} else {
			const body = JSON.parse(text);
			asked.push({ url: request.url ?? "", body });
			response.end(JSON.stringify({ rows: report(body) }));
		}
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	endpoints = { tokenUrl: `${base}/token`, dataUrl: base };
});
afterEach(() => new Promise<void>((resolve) => server.close(() => resolve())));

const site = (siteUrl: string, permissionLevel = "siteRestrictedUser") => ({ siteUrl, permissionLevel });

describe("findProperty", () => {
	it("prefers the domain property and asks for read access only", async () => {
		sites = [site("https://www.acme.example/"), site("sc-domain:acme.example")];
		await expect(findProperty(account, "acme.example", endpoints)).resolves.toBe("sc-domain:acme.example");
		expect(scope).toBe("https://www.googleapis.com/auth/webmasters.readonly");
	});

	it("falls back to the site's own address", async () => {
		sites = [
			site("http://acme.example/"),
			site("https://www.acme.example/blog/"),
			site("https://www.acme.example/"),
			site("https://other.example/"),
		];
		await expect(findProperty(account, "acme.example", endpoints)).resolves.toBe("https://www.acme.example/");
	});

	it.each([
		["nothing", []],
		["another site", [site("sc-domain:notacme.example"), site("https://acme.example.evil.test/")]],
		["an unverified property", [site("sc-domain:acme.example", "siteUnverifiedUser")]],
	])("says there's no access when the account sees %s", async (_name, seen) => {
		sites = seen;
		await expect(findProperty(account, "acme.example", endpoints)).rejects.toMatchObject({ problem: "no_access" });
	});
});

describe("fetchConsoleKeywords", () => {
	const row = (keys: string[], clicks: number, impressions: number, position: number) => ({
		keys,
		clicks,
		impressions,
		position,
	});

	it("joins each keyword to its best page and rebuilds the past months", async () => {
		report = ({ dimensions, startDate }) => {
			if (dimensions.length === 2) {
				return [
					row(["shoes", "https://acme.example/few"], 1, 900, 3),
					row(["shoes", "https://acme.example/many"], 5, 10, 4),
				];
			}
			if (startDate === "2026-11-26") return [row(["shoes"], 6, 910, 3.4), row(["boots"], 0, 2000, 24.1)];
			return startDate === "2026-11-01" ? [row(["shoes"], 2, 50, 9.9)] : [];
		};
		const data = await fetchConsoleKeywords(
			account,
			"sc-domain:acme.example",
			new Date("2026-12-26T10:00:00Z"),
			endpoints,
		);
		expect(data).toMatchObject({ total: 2, topThree: 1, topTen: 1, visits: null });
		expect(data.keywords.map(({ keyword, url, clicks }) => ({ keyword, url, clicks }))).toEqual([
			{ keyword: "boots", url: null, clicks: 0 },
			{ keyword: "shoes", url: "https://acme.example/many", clicks: 6 },
		]);
		expect(data.history).toEqual([{ month: "2026-11", total: 1, topTen: 1, visits: 2 }]);
		expect(asked[0].url).toBe("/webmasters/v3/sites/sc-domain%3Aacme.example/searchAnalytics/query");
		expect(asked.map(({ body }) => `${body.startDate} ${body.endDate}`)).toEqual(
			expect.arrayContaining(["2026-11-26 2026-12-23", "2025-12-01 2025-12-31", "2026-02-01 2026-02-28"]),
		);
	});

	it("leaves out a month Google is still counting", async () => {
		await fetchConsoleKeywords(account, "sc-domain:acme.example", new Date("2026-12-02T10:00:00Z"), endpoints);
		const months = asked.filter(({ body }) => body.startDate.endsWith("-01")).map(({ body }) => body.startDate);
		expect(months).toContain("2026-10-01");
		expect(months).not.toContain("2026-11-01");
	});
});

describe("fetchAiVisits", () => {
	it("limits every report to AI answers, except the one for all Google clicks", async () => {
		// Google sends no position with these rows.
		report = ({ dimensions, scope: limit }) => [
			{ keys: [`${limit} ${dimensions[0]}`], clicks: 1, impressions: 9, ctr: 0.1 },
		];
		const window = { from: "2026-12-15", to: "2026-12-21", days: 7, previousFrom: "2026-12-08" };
		const visits = await fetchAiVisits(account, "sc-domain:acme.example", window, endpoints);
		const row = (key: string) => [{ key, clicks: 1, impressions: 9 }];
		expect(visits).toEqual({
			ai: row("generativeAi date"),
			all: row("overall date"),
			pages: row("generativeAi page"),
			countries: row("generativeAi country"),
			devices: row("generativeAi device"),
		});
		expect(asked.map(({ body }) => `${body.dimensions[0]} ${body.startDate} ${body.endDate}`).sort()).toEqual([
			"country 2026-12-15 2026-12-21",
			"date 2026-12-08 2026-12-21",
			"date 2026-12-08 2026-12-21",
			"device 2026-12-15 2026-12-21",
			"page 2026-12-15 2026-12-21",
		]);
	});
});

describe("proving a site", () => {
	const target = { domain: "acme.example", homepage: "https://www.acme.example/" };

	it("offers a record for the whole domain and a tag for the homepage", async () => {
		await expect(siteProofs(account, target, endpoints)).resolves.toEqual({
			...target,
			record: "DNS_TXT INET_DOMAIN acme.example",
			tag: '<meta name="google-site-verification" content="META SITE https://www.acme.example/" />',
		});
	});

	it.each([
		["DNS_TXT" as const, "sc-domain:acme.example"],
		["META" as const, "https://www.acme.example/"],
	])("adds the site to the account once Google finds the %s proof", async (method, property) => {
		await claimSite(account, method, target, endpoints);
		expect(added).toEqual([`/webmasters/v3/sites/${property} https://www.googleapis.com/auth/webmasters`]);
	});

	it("adds nothing while the proof isn't published", async () => {
		published = false;
		await expect(claimSite(account, "DNS_TXT", target, endpoints)).rejects.toMatchObject({ problem: "bad_property" });
		expect(added).toEqual([]);
	});
});
