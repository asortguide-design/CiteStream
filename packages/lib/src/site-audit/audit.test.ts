import { describe, expect, it, vi } from "vitest";
import { auditSite, choosePages, compareAudits, type FetchPage, ownSite, readSitemap, SiteUnreachableError } from ".";

type Reply = { status?: number; headers?: Record<string, string>; body?: string };

const words = "Plain readable words about earbuds. ".repeat(20);
const good = (extra = "") =>
	`<!doctype html><html lang="en"><head><title>T</title><meta name="description" content="D"><link rel="canonical" href="https://shop.example/"><script type="application/ld+json">{"@type":"Organization"}</script></head><body><h1>H</h1>${words}${extra}</body></html>`;

function site(replies: Record<string, Reply | "down">) {
	return vi.fn<FetchPage>(async (url) => {
		const reply = replies[url] ?? { status: 404 };
		if (reply === "down") throw new Error("connect ECONNREFUSED");
		return {
			status: reply.status ?? 200,
			headers: reply.headers ?? { "content-type": "text/html" },
			body: reply.body ?? "",
		};
	});
}

const audit = (replies: Record<string, Reply | "down">, citedUrls: string[] = []) => {
	const fetch = site(replies);
	return { fetch, result: auditSite({ website: "https://shop.example", additionalDomains: [], citedUrls, fetch }) };
};

const HOME = "https://shop.example/";
const ROBOTS = "https://shop.example/robots.txt";
const SITEMAP = "https://shop.example/sitemap.xml";
const urlset = (...urls: string[]) => `<urlset>${urls.map((url) => `<url><loc>${url}</loc></url>`).join("")}</urlset>`;
const healthy = { [HOME]: { body: good() }, [ROBOTS]: { body: "" }, [SITEMAP]: { body: urlset(HOME) } };

describe("auditing a site", () => {
	it("gives a site with nothing wrong full marks", async () => {
		const result = await audit(healthy).result;
		expect(result.findings).toEqual([]);
		expect(result.score).toBe(100);
	});

	it("takes nothing off for keeping training crawlers out", async () => {
		const body = "User-agent: GPTBot\nUser-agent: CCBot\nUser-agent: Google-Extended\nDisallow: /";
		const result = await audit({ ...healthy, [ROBOTS]: { body } }).result;
		expect(result.score).toBe(100);
		expect(result.findings).toMatchObject([
			{ key: "training_blocked", points: 0, crawlers: ["GPTBot", "Google-Extended", "CCBot"] },
		]);
	});

	it("puts a blocked search crawler first and takes its points off", async () => {
		const result = await audit({ ...healthy, [ROBOTS]: { body: "User-agent: *\nDisallow: /" } }).result;
		expect(result.findings[0]).toMatchObject({ key: "search_blocked", points: 35, pages: [HOME] });
		expect(result.score).toBe(60);
	});

	it("treats a missing robots.txt as open and a failing one as shut", async () => {
		const missing = await audit({ ...healthy, [ROBOTS]: { status: 404 } }).result;
		expect(missing.robots).toBe("missing");
		expect(missing.score).toBe(100);
		const failing = await audit({ ...healthy, [ROBOTS]: { status: 503 } }).result;
		expect(failing.crawlers.every((crawler) => crawler.access === "blocked")).toBe(true);
		expect(failing.score).toBe(60);
	});

	it("adds up: the score is what the areas keep, and the areas lose what the findings cost", async () => {
		const result = await audit({
			[HOME]: { body: '<html><body><a href="/gone">x</a></body></html>' },
			[ROBOTS]: { body: "User-agent: PerplexityBot\nDisallow: /" },
			"https://shop.example/gone": { status: 404 },
		}).result;
		const lost = result.findings.reduce((sum, finding) => sum + finding.points, 0);
		const kept = result.areas.reduce((sum, area) => sum + area.points, 0);
		expect(kept + lost).toBeCloseTo(100, 5);
		expect(result.score).toBe(Math.round(kept));
		expect(result.findings.map((finding) => finding.key)).toEqual(
			expect.arrayContaining(["needs_javascript", "title_missing", "page_errors", "broken_links", "sitemap_missing"]),
		);
	});

	it("names the page that links to a dead one", async () => {
		const result = await audit({
			...healthy,
			[HOME]: { body: good('<a href="/gone/#top">x</a>') },
			"https://shop.example/gone/": { status: 410 },
		}).result;
		expect(result.findings.find((finding) => finding.key === "broken_links")?.links).toEqual([
			{ from: HOME, to: "https://shop.example/gone/" },
		]);
	});

	it("calls a refusal a refusal, and keeps the unread points off the score", async () => {
		const result = await audit({ ...healthy, [HOME]: { status: 403 } }).result;
		expect(result.findings[0]).toMatchObject({ key: "pages_refused", points: 25 });
		expect(result.areas.filter((area) => area.points === 0).map((area) => area.key)).toEqual([
			"open",
			"readable",
			"signals",
		]);
	});

	it("reads pages AI cites before others", async () => {
		const cited = "https://shop.example/warranty";
		const result = await audit(
			{ ...healthy, [SITEMAP]: { body: urlset("https://shop.example/a", cited) }, [cited]: { body: good() } },
			[cited],
		).result;
		expect(result.pages[1]).toMatchObject({ url: cited, cited: true });
	});
});

describe("staying on the brand's own site", () => {
	it("follows a redirect to its own host and never to another", async () => {
		const own = await audit({
			[HOME]: { status: 301, headers: { location: "https://www.shop.example/" } },
			"https://www.shop.example/": { body: good() },
		}).result;
		expect(own.origin).toBe("https://www.shop.example");

		const away = audit({ [HOME]: { status: 302, headers: { location: "https://elsewhere.example/" } } });
		await expect(away.result).rejects.toMatchObject({ redirectsTo: "https://elsewhere.example/" });
		expect(away.fetch.mock.calls.map(([url]) => url)).toEqual([HOME]);
	});

	it("asks the fetcher not to follow redirects itself", async () => {
		const { fetch, result } = audit(healthy);
		await result;
		expect(fetch.mock.calls.every(([, options]) => options.followRedirect === false)).toBe(true);
	});

	it("doesn't fetch a sitemap robots.txt places on another host", async () => {
		const { fetch, result } = audit({ ...healthy, [ROBOTS]: { body: "Sitemap: http://169.254.169.254/latest" } });
		await result;
		expect(fetch.mock.calls.some(([url]) => url.includes("169.254"))).toBe(false);
	});

	it("reports a site that doesn't answer instead of scoring it", async () => {
		await expect(audit({ [HOME]: "down" }).result).rejects.toBeInstanceOf(SiteUnreachableError);
	});

	it("gives up on a redirect loop", async () => {
		await expect(audit({ [HOME]: { status: 302, headers: { location: "/" } } }).result).rejects.toBeInstanceOf(
			SiteUnreachableError,
		);
	});

	it.each([
		["https://shop.example/a", true],
		["https://help.shop.example/", true],
		["https://notshop.example/", false],
		["https://shop.example.evil.example/", false],
		["https://shop.example:8080/", false],
		["https://user:pass@shop.example/", false],
		["file:///etc/passwd", false],
	])("ownSite(%s) is %s", (url, expected) => {
		expect(ownSite(["www.shop.example"])(url)).toBe(expected);
	});
});

describe("choosing pages", () => {
	it("skips other hosts, files, repeats and the homepage", () => {
		expect(
			choosePages({
				home: HOME,
				cited: ["https://shop.example/a/", "https://other.example/x"],
				sitemap: ["https://shop.example/a/b/c", "https://shop.example/b", "https://shop.example/logo.png"],
				links: ["https://shop.example/a#top", "https://shop.example", "https://shop.example/c#x"],
			}),
		).toEqual([
			"https://shop.example/a/",
			"https://shop.example/b",
			"https://shop.example/a/b/c",
			"https://shop.example/c",
		]);
	});

	it("reads sitemaps, indexes and escaped addresses", () => {
		expect(readSitemap("<sitemapindex><sitemap><loc> https://a.example/1.xml </loc></sitemap></sitemapindex>")).toEqual(
			{
				index: true,
				urls: ["https://a.example/1.xml"],
			},
		);
		expect(
			readSitemap('<urlset xmlns="x"><url><loc>https://a.example/?a=1&amp;b=2</loc></url></urlset>')?.urls,
		).toEqual(["https://a.example/?a=1&b=2"]);
		expect(readSitemap("<html>Not found</html>")).toBeNull();
	});
});

describe("comparing audits", () => {
	it("says what was fixed, what is new and what covers fewer pages", async () => {
		const page = "https://shop.example/a";
		const bare = "<html><body>x</body></html>";
		const before = await audit({
			[HOME]: { body: bare },
			[SITEMAP]: { body: urlset(page) },
			[page]: { body: bare },
			[ROBOTS]: { body: "User-agent: *\nDisallow: /" },
		}).result;
		const after = await audit({ [HOME]: { body: good() }, [page]: { body: bare }, [SITEMAP]: "down" }, [page]).result;
		const changes = compareAudits(before, after);
		expect(changes.fixed.map((finding) => finding.key)).toEqual(["search_blocked", "request_blocked"]);
		expect(changes.appeared).toEqual(["sitemap_missing"]);
		expect(changes.improved).toContainEqual({ key: "title_missing", before: 2, now: 1 });
	});
});
