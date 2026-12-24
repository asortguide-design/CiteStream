import { describe, expect, it } from "vitest";
import { readPage } from "./page";

const URL_ = "https://shop.example/guides/";
const read = (html: string, headers = {}) => readPage(html, URL_, headers).reading;

describe("reading a page without JavaScript", () => {
	it("reads its title, description, canonical, heading and language", () => {
		const reading = read(`<!doctype html><html lang="hi"><head><title> Earbuds
			guide </title><meta name="Description" content="Pick a pair"><link rel="canonical" href="/guides"></head>
			<body><h1>Guide</h1><svg><title>Logo</title></svg></body></html>`);
		expect(reading).toMatchObject({
			title: "Earbuds guide",
			description: "Pick a pair",
			canonical: "https://shop.example/guides",
			h1Count: 1,
			lang: "hi",
			noindex: null,
		});
	});

	it("counts only words a crawler sees before scripts run", () => {
		const reading = read(
			"<html><head><title>One two</title><style>a b</style></head><body><div id=root></div><noscript>Turn on JavaScript</noscript><script>var a = 'x y z'</script><p>three little words</p></body></html>",
		);
		expect(reading.words).toBe(3);
	});

	it("counts words in scripts that don't put spaces between them", () => {
		expect(read("<html><body>最好的无线耳机推荐</body></html>").words).toBeGreaterThan(1);
	});

	it("tells working structured data from broken", () => {
		const block = (body: string) => `<script type="application/ld+json">${body}</script>`;
		const reading = read(
			`<html><head>${block('{"@graph":[{"@type":"Organization"},{"@type":["Product","Thing"]}]}')}${block('{"@type":"FAQPage",}')}</head><body></body></html>`,
		);
		expect(reading.structuredData).toEqual({ valid: 1, broken: 1, types: ["Organization", "Product", "Thing"] });
	});

	it("resolves links against the page's base", () => {
		const { links } = readPage(
			'<html><head><base href="https://shop.example/en/"></head><body><a href="a">A</a><a href="mailto:x@y.example">M</a></body></html>',
			URL_,
			{},
		);
		expect(links[0]).toBe("https://shop.example/en/a");
	});

	it("survives HTML with no document around it", () => {
		expect(read("<h1>Hello</h1>").h1Count).toBe(1);
		expect(read("").words).toBe(0);
	});
});

describe("noindex", () => {
	const page = (meta: string) => `<html><head>${meta}</head><body></body></html>`;

	it.each([
		['<meta name="robots" content="NOINDEX, follow">', "meta"],
		['<meta name="googlebot" content="none">', "meta"],
		['<meta name="robots" content="index, follow">', null],
		['<meta name="otherbot" content="noindex">', null],
	])("reads %s", (meta, expected) => {
		expect(read(page(meta)).noindex).toBe(expected);
	});

	it.each([
		["noindex", "header"],
		["bingbot: noindex, nofollow", "header"],
		["otherbot: noindex", null],
		["unavailable_after: 25 Jun 2010 15:00:00 PST", null],
		[["nofollow", "none"], "header"],
	])("reads the header %s", (value, expected) => {
		expect(read(page(""), { "x-robots-tag": value }).noindex).toBe(expected);
	});
});
