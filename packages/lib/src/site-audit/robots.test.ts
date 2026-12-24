import { describe, expect, it } from "vitest";
import { isAllowed, parseRobots } from "./robots";

const allowed = (text: string, token: string, path: string) => isAllowed(parseRobots(text), token, path);

describe("robots.txt", () => {
	it("allows everything when there are no rules", () => {
		expect(allowed("", "GPTBot", "/")).toBe(true);
		expect(allowed("User-agent: *\nDisallow:", "GPTBot", "/")).toBe(true);
	});

	it("uses a crawler's own group instead of the catch-all", () => {
		const text = "User-agent: *\nDisallow: /\n\nUser-agent: OAI-SearchBot\nDisallow: /cart";
		expect(allowed(text, "OAI-SearchBot", "/")).toBe(true);
		expect(allowed(text, "OAI-SearchBot", "/cart/1")).toBe(false);
		expect(allowed(text, "PerplexityBot", "/")).toBe(false);
	});

	it("shares rules between agents listed together, whatever sits between them", () => {
		const text = "User-agent: GPTBot\nSitemap: https://a.example/s.xml\n\nUser-agent: ccbot # training\nDisallow: /";
		expect(allowed(text, "GPTBot", "/")).toBe(false);
		expect(allowed(text, "CCBot", "/")).toBe(false);
		expect(allowed(text, "ClaudeBot", "/")).toBe(true);
		expect(parseRobots(text).sitemaps).toEqual(["https://a.example/s.xml"]);
	});

	it("merges every group that names the same crawler", () => {
		const text = "User-agent: GPTBot\nDisallow: /a\nUser-agent: *\nDisallow: /b\nUser-agent: gptbot/1.1\nDisallow: /c";
		expect(["/a", "/b", "/c"].map((path) => allowed(text, "GPTBot", path))).toEqual([false, true, false]);
	});

	it("doesn't confuse crawlers whose names start alike", () => {
		const text = "User-agent: Applebot\nDisallow: /\nUser-agent: Claude\nDisallow: /";
		expect(allowed(text, "Applebot-Extended", "/")).toBe(true);
		expect(allowed(text, "ClaudeBot", "/")).toBe(true);
	});

	it("lets the longest rule win, and Allow win a tie", () => {
		const text = "User-agent: *\nDisallow: /shop\nAllow: /shop/help\nDisallow: /page\nAllow: /page";
		expect(allowed(text, "Bingbot", "/shop/cart")).toBe(false);
		expect(allowed(text, "Bingbot", "/shop/help/returns")).toBe(true);
		expect(allowed(text, "Bingbot", "/page")).toBe(true);
	});

	it.each([
		["/*.pdf$", "/files/a.pdf", false],
		["/*.pdf$", "/files/a.pdf?x=1", true],
		["/a*b*c", "/a-1-b-2-c-3", false],
		["/a*b*c", "/a-1-c-2-b", true],
		["/fish$", "/fish", false],
		["/fish$", "/fish/", true],
		["/*?sort=", "/list?sort=price", false],
		["*", "/anything", false],
		["/ab*b$", "/ab", true],
	])("matches %s against %s", (rule, path, expected) => {
		expect(allowed(`User-agent: *\nDisallow: ${rule}`, "Googlebot", path)).toBe(expected);
	});

	it("compares escaped and plain spellings of a path as the same", () => {
		expect(allowed("User-agent: *\nDisallow: /caf%c3%a9", "Googlebot", "/café")).toBe(false);
		expect(allowed("User-agent: *\nDisallow: /%7Ejoe", "Googlebot", "/~joe")).toBe(false);
	});

	it("reads files with a BOM, bare CRs and rules before any agent", () => {
		expect(allowed("\uFEFFUser-agent: *\rDisallow: /x", "Googlebot", "/x")).toBe(false);
		expect(allowed("Disallow: /\nUser-agent: *\nAllow: /", "Googlebot", "/x")).toBe(true);
	});

	it("stays fast on a pattern built to backtrack", () => {
		const began = performance.now();
		allowed(`User-agent: *\nDisallow: /${"a*".repeat(2000)}b$`, "Googlebot", `/${"a".repeat(20_000)}`);
		expect(performance.now() - began).toBeLessThan(200);
	});
});
