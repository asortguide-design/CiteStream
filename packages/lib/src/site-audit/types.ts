/** What a crawler is for decides what blocking it costs: only `search` and `request` put a site in answers. */
export type CrawlerPurpose = "search" | "request" | "training";

export interface Crawler {
	/** The product token, as written in robots.txt. */
	token: string;
	company: string;
	purpose: CrawlerPurpose;
}

/**
 * Tokens and purposes as each company documents them:
 * developers.openai.com/api/docs/bots, support.claude.com/en/articles/8896518,
 * docs.perplexity.ai/docs/resources/perplexity-crawlers, developers.google.com/crawling/docs/google-extended,
 * support.apple.com/en-us/119829, developers.facebook.com/documentation/sharing/webmasters/web-crawlers.
 */
export const CRAWLERS: readonly Crawler[] = [
	{ token: "OAI-SearchBot", company: "ChatGPT", purpose: "search" },
	{ token: "Googlebot", company: "Google", purpose: "search" },
	{ token: "PerplexityBot", company: "Perplexity", purpose: "search" },
	{ token: "Claude-SearchBot", company: "Claude", purpose: "search" },
	{ token: "Bingbot", company: "Bing and Copilot", purpose: "search" },
	{ token: "ChatGPT-User", company: "ChatGPT", purpose: "request" },
	{ token: "Claude-User", company: "Claude", purpose: "request" },
	{ token: "GPTBot", company: "OpenAI", purpose: "training" },
	{ token: "ClaudeBot", company: "Anthropic", purpose: "training" },
	{ token: "Google-Extended", company: "Google", purpose: "training" },
	{ token: "Applebot-Extended", company: "Apple", purpose: "training" },
	{ token: "meta-externalagent", company: "Meta", purpose: "training" },
	{ token: "CCBot", company: "Common Crawl", purpose: "training" },
];

export interface CrawlerAccess {
	token: string;
	access: "allowed" | "partly" | "blocked";
	/** The checked pages it may not read. */
	blocked: string[];
}

export type PageState = "ok" | "error" | "refused" | "offsite" | "unreachable";

export interface PageReading {
	title: string | null;
	description: string | null;
	canonical: string | null;
	h1Count: number;
	lang: string | null;
	/** Where the page says to leave it out of search, if it does. */
	noindex: "meta" | "header" | null;
	structuredData: { valid: number; broken: number; types: string[] };
	/** Words in the HTML before any script runs. */
	words: number;
}

export interface CheckedPage {
	url: string;
	home: boolean;
	/** An AI answer has cited it. */
	cited: boolean;
	state: PageState;
	status: number | null;
	ms: number | null;
	/** Null when the page didn't open, or isn't HTML. */
	reading: PageReading | null;
}

export const AREAS = ["access", "open", "readable", "signals", "discovery"] as const;
export type AreaKey = (typeof AREAS)[number];

export interface AreaScore {
	key: AreaKey;
	points: number;
	max: number;
}

export const FINDING_KEYS = [
	"robots_unreachable",
	"search_blocked",
	"request_blocked",
	"page_errors",
	"pages_refused",
	"redirects_away",
	"noindex",
	"needs_javascript",
	"title_missing",
	"description_missing",
	"structured_data_broken",
	"structured_data_missing",
	"canonical_elsewhere",
	"h1_count",
	"lang_missing",
	"sitemap_missing",
	"sitemap_broken",
	"broken_links",
	"slow_pages",
	"training_blocked",
	"canonical_missing",
] as const;
export type FindingKey = (typeof FINDING_KEYS)[number];

export interface AuditFinding {
	key: FindingKey;
	area: AreaKey;
	/** Taken off the score; 0 for something worth knowing that costs nothing. */
	points: number;
	pages: string[];
	crawlers: string[];
	/** Links that lead to a page that didn't open. */
	links: { from: string; to: string }[];
}

export interface AuditResult {
	version: 1;
	origin: string;
	robots: "found" | "missing" | "unreachable";
	sitemap: { state: "found" | "missing" | "broken"; url: string | null; pages: number };
	llmsTxt: boolean;
	crawlers: CrawlerAccess[];
	pages: CheckedPage[];
	areas: AreaScore[];
	findings: AuditFinding[];
	/** Time ran out before every chosen page was read. */
	incomplete: boolean;
}

export interface AuditChanges {
	fixed: AuditFinding[];
	appeared: FindingKey[];
	/** Findings still there on fewer pages than before. */
	improved: { key: FindingKey; before: number; now: number }[];
}

/** Below this, a page has next to nothing to read without JavaScript. */
export const MIN_WORDS = 50;
export const SLOW_MS = 2_500;
