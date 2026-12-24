import { parseHTML } from "linkedom";
import type { PageReading } from "./types";

type Headers = Record<string, string | string[] | undefined>;

const MAX_TEXT = 60_000;
/** `X-Robots-Tag` directives that themselves contain a colon, so aren't a crawler's name. */
const VALUED_DIRECTIVE = /^(unavailable_after|max-snippet|max-image-preview|max-video-preview)$/i;
const SEARCH_AGENTS = new Set(["robots", "googlebot", "bingbot", "oai-searchbot", "perplexitybot", "claude-searchbot"]);

const saysNoindex = (directives: string) =>
	directives
		.toLowerCase()
		.split(",")
		.some((directive) => ["noindex", "none"].includes(directive.trim()));

function headerNoindex(headers: Headers): boolean {
	const value = headers["x-robots-tag"];
	const lines = Array.isArray(value) ? value : value ? [value] : [];
	return lines.some((line) => {
		const named = line.match(/^\s*([\w-]+)\s*:(.*)$/);
		if (!named || VALUED_DIRECTIVE.test(named[1])) return saysNoindex(line);
		return SEARCH_AGENTS.has(named[1].toLowerCase()) && saysNoindex(named[2]);
	});
}

function collectTypes(node: unknown, types: Set<string>): void {
	if (Array.isArray(node)) {
		for (const item of node) collectTypes(item, types);
		return;
	}
	if (typeof node !== "object" || node === null) return;
	const record = node as Record<string, unknown>;
	for (const type of [record["@type"]].flat()) if (typeof type === "string") types.add(type);
	collectTypes(record["@graph"], types);
}

function readStructuredData(blocks: string[]): PageReading["structuredData"] {
	const types = new Set<string>();
	let broken = 0;
	for (const block of blocks) {
		try {
			collectTypes(JSON.parse(block), types);
		} catch {
			broken++;
		}
	}
	return { valid: blocks.length - broken, broken, types: [...types].slice(0, 12) };
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });

function countWords(text: string): number {
	let words = 0;
	for (const segment of segmenter.segment(text.slice(0, MAX_TEXT))) if (segment.isWordLike) words++;
	return words;
}

const clean = (text: string | null | undefined): string | null => text?.replace(/\s+/g, " ").trim() || null;

function resolve(href: string | null | undefined, base: string): string | null {
	if (!href?.trim()) return null;
	try {
		return new URL(href.trim(), base).href;
	} catch {
		return null;
	}
}

/** What a crawler that runs no JavaScript gets from a page. */
export function readPage(html: string, url: string, headers: Headers): { reading: PageReading; links: string[] } {
	const { document } = parseHTML(/<html[\s>]/i.test(html) ? html : `<html><body>${html}</body></html>`);
	const metas = [...document.querySelectorAll("meta[name]")].map((meta) => ({
		name: (meta.getAttribute("name") ?? "").toLowerCase(),
		content: meta.getAttribute("content") ?? "",
	}));
	const base = resolve(document.querySelector("base[href]")?.getAttribute("href"), url) ?? url;
	const canonical = [...document.querySelectorAll("link[rel][href]")].find((link) =>
		(link.getAttribute("rel") ?? "").toLowerCase().split(/\s+/).includes("canonical"),
	);
	const links = [...document.querySelectorAll("a[href]")]
		.map((link) => resolve(link.getAttribute("href"), base))
		.filter((link): link is string => link !== null);
	const structuredData = readStructuredData(
		[...document.querySelectorAll("script[type]")]
			.filter((script) => script.getAttribute("type")?.trim().toLowerCase() === "application/ld+json")
			.map((script) => script.textContent ?? ""),
	);
	const h1Count = document.querySelectorAll("h1").length;
	const title = clean((document.querySelector("head title") ?? document.querySelector("title"))?.textContent);
	const metaNoindex = metas.some((meta) => SEARCH_AGENTS.has(meta.name) && saysNoindex(meta.content));

	for (const hidden of document.querySelectorAll("script, style, noscript, template, svg, title")) hidden.remove();

	return {
		reading: {
			title,
			description: clean(metas.find((meta) => meta.name === "description")?.content),
			canonical: resolve(canonical?.getAttribute("href"), base),
			h1Count,
			lang: clean(document.documentElement?.getAttribute("lang")),
			noindex: metaNoindex ? "meta" : headerNoindex(headers) ? "header" : null,
			structuredData,
			words: countWords(document.documentElement?.textContent ?? ""),
		},
		links,
	};
}
