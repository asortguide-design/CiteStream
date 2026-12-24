import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fetchGa4Traffic, readPropertyId, testGa4 } from "@/server/ga4-client";
import { GoogleApiError, readServiceAccount } from "@/server/google-api";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
	modulusLength: 2048,
	privateKeyEncoding: { type: "pkcs8", format: "pem" },
	publicKeyEncoding: { type: "spki", format: "pem" },
});

const keyFile = (over: Record<string, unknown> = {}) =>
	JSON.stringify({
		type: "service_account",
		project_id: "demo",
		private_key_id: "key-1",
		private_key: privateKey,
		client_email: "reader@demo.iam.gserviceaccount.com",
		token_uri: "https://attacker.example/token",
		...over,
	});

const RANGE = { from: "2026-01-01", to: "2026-01-31", currency: "INR" };

interface Seen {
	token: URLSearchParams[];
	reports: { url: string; auth: string; body: Record<string, unknown> }[];
}

let server: Server;
let endpoints: { tokenUrl: string; dataUrl: string };
let seen: Seen;
let answer: { tokenStatus: number; reportStatus: number; reportBody: (offset: number, limit: number) => unknown };

async function bodyOf(request: IncomingMessage): Promise<string> {
	let text = "";
	for await (const chunk of request) text += chunk;
	return text;
}

const row = (date: string, source: string, page: string, ...metrics: string[]) => ({
	dimensionValues: [date, source, page].map((value) => ({ value })),
	metricValues: metrics.map((value) => ({ value })),
});

beforeEach(async () => {
	seen = { token: [], reports: [] };
	answer = { tokenStatus: 200, reportStatus: 200, reportBody: () => ({ rowCount: 0 }) };
	server = createServer(async (request, response) => {
		const body = await bodyOf(request);
		response.setHeader("Content-Type", "application/json");
		if (request.url === "/token") {
			seen.token.push(new URLSearchParams(body));
			response.statusCode = answer.tokenStatus;
			response.end(JSON.stringify(answer.tokenStatus === 200 ? { access_token: "tok" } : { error: "invalid_grant" }));
			return;
		}
		const json = JSON.parse(body);
		seen.reports.push({ url: request.url ?? "", auth: request.headers.authorization ?? "", body: json });
		response.statusCode = answer.reportStatus;
		response.end(JSON.stringify(answer.reportBody(Number(json.offset), Number(json.limit))));
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	endpoints = { tokenUrl: `${base}/token`, dataUrl: base };
});

afterEach(() => new Promise<void>((resolve) => server.close(() => resolve())));

const account = () => {
	const read = readServiceAccount(keyFile());
	if (!read) throw new Error("key file should be readable");
	return read;
};

const problemOf = async (attempt: Promise<unknown>) => {
	const error = await attempt.then(
		() => null,
		(e: unknown) => e,
	);
	return error instanceof GoogleApiError ? error.problem : error;
};

describe("signing in", () => {
	it("sends a short-lived RS256 assertion Google can verify, asking for read access only", async () => {
		await testGa4(account(), "123456", RANGE, endpoints);
		const assertion = seen.token[0].get("assertion") ?? "";
		const [header, claims, signature] = assertion.split(".");
		expect(seen.token[0].get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
		expect(
			verify(
				"RSA-SHA256",
				Buffer.from(`${header}.${claims}`),
				createPublicKey(publicKey),
				Buffer.from(signature, "base64url"),
			),
		).toBe(true);
		const decoded = JSON.parse(Buffer.from(claims, "base64url").toString());
		expect(decoded).toMatchObject({
			iss: "reader@demo.iam.gserviceaccount.com",
			aud: "https://oauth2.googleapis.com/token",
			scope: "https://www.googleapis.com/auth/analytics.readonly",
		});
		expect(decoded.exp - decoded.iat).toBeLessThanOrEqual(3600);
		expect(seen.reports[0]).toMatchObject({ url: "/v1beta/properties/123456:runReport", auth: "Bearer tok" });
	});
});

describe("reading a report", () => {
	it("follows every page, maps sources, drops lookalikes and adds up rows that become the same", async () => {
		const rows = [
			row("20260101", "chatgpt.com", "/a", "3", "1", "10.5"),
			row("20260101", "chat.openai.com", "/a/", "2", "0", "0"),
			row("20260101", "chatgpt.com.phish.example", "/a", "99", "0", "0"),
			row("20260102", "perplexity.ai", "(not set)", "4", "0.5", "0"),
			row("20260103", "claude.ai", "/b", "1", "0", "0"),
		];
		answer.reportBody = (offset, limit) => ({ rowCount: rows.length, rows: rows.slice(offset, offset + limit) });
		const traffic = await fetchGa4Traffic(account(), "123456", RANGE, endpoints, 2);
		expect(seen.reports.map((r) => r.body.offset)).toEqual(["0", "2", "4"]);
		expect(traffic).toEqual([
			{ day: "2026-01-01", assistant: "chatgpt", landingPage: "/a", sessions: 5, conversions: 1, revenue: 10.5 },
			{ day: "2026-01-02", assistant: "perplexity", landingPage: "", sessions: 4, conversions: 0.5, revenue: 0 },
			{ day: "2026-01-03", assistant: "claude", landingPage: "/b", sessions: 1, conversions: 0, revenue: 0 },
		]);
	});

	it("treats a property with no AI visits as an empty report", async () => {
		await expect(fetchGa4Traffic(account(), "123456", RANGE, endpoints)).resolves.toEqual([]);
	});
});

describe("what went wrong", () => {
	it.each([
		[
			403,
			{ error: { status: "PERMISSION_DENIED", message: "User does not have sufficient permissions" } },
			"no_access",
		],
		[
			403,
			{ error: { status: "PERMISSION_DENIED", message: "x", details: [{ reason: "SERVICE_DISABLED" }] } },
			"api_disabled",
		],
		[
			403,
			{ error: { message: "Google Analytics Data API has not been used in project 1 before or it is disabled." } },
			"api_disabled",
		],
		[400, { error: { status: "INVALID_ARGUMENT" } }, "bad_property"],
		[404, {}, "bad_property"],
		[401, {}, "key_revoked"],
		[429, {}, "quota"],
		[503, {}, "unreachable"],
	])("reads a %i answer", async (status, body, problem) => {
		answer.reportStatus = status;
		answer.reportBody = () => body;
		expect(await problemOf(testGa4(account(), "123456", RANGE, endpoints))).toBe(problem);
	});

	it("reports a refused sign-in as a revoked key", async () => {
		answer.tokenStatus = 400;
		expect(await problemOf(testGa4(account(), "123456", RANGE, endpoints))).toBe("key_revoked");
		expect(seen.reports).toEqual([]);
	});

	it("reports a server that isn't there", async () => {
		const gone = { tokenUrl: "http://127.0.0.1:1/token", dataUrl: "http://127.0.0.1:1" };
		expect(await problemOf(testGa4(account(), "123456", RANGE, gone))).toBe("unreachable");
	});
});

describe("reading the key file", () => {
	it("keeps only what signing needs", () => {
		expect(Object.keys(account()).sort()).toEqual(["email", "keyId", "privateKey"]);
	});

	it.each([
		["not JSON", "{"],
		["an OAuth client file", JSON.stringify({ web: { client_id: "x" } })],
		["a personal address", keyFile({ client_email: "me@example.com" })],
		["a broken key", keyFile({ private_key: "-----BEGIN PRIVATE KEY-----\nnope\n-----END PRIVATE KEY-----" })],
		[
			"a key of another kind",
			keyFile({
				private_key: generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }),
			}),
		],
	])("refuses %s", (_name, json) => {
		expect(readServiceAccount(json)).toBeNull();
	});
});

describe("readPropertyId", () => {
	it("takes the number, with or without its prefix, and refuses a measurement id", () => {
		expect(readPropertyId(" 123456789 ")).toBe("123456789");
		expect(readPropertyId("properties/123456789")).toBe("123456789");
		expect(readPropertyId("G-ABC1234")).toBeNull();
		expect(readPropertyId("123456/../x")).toBeNull();
	});
});
