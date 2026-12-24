import { z } from "zod";

export const SEARCH_KINDS = ["keywords", "backlinks"] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const MAX_KEYWORDS = 1000;
export const MAX_LINKS = 1000;
export const MAX_DOMAINS = 1000;
export const MAX_ANCHORS = 200;

const count = z.number().int().nonnegative();
const amount = z.number().nonnegative();

const rankedKeywordSchema = z.object({
	keyword: z.string().max(400),
	/** Place in Google's organic results; an average, so not always whole, when it comes from Search Console. */
	position: z.number().positive(),
	/** Searches a month in the market that was checked. */
	volume: count.nullable(),
	/** 0 to 100, how hard the first page is to reach. */
	difficulty: z.number().min(0).max(100).nullable(),
	intent: z.string().max(40).nullable(),
	/** US dollars an advertiser pays per click. */
	cpc: amount.nullable(),
	url: z.string().max(2000).nullable(),
	/** Estimated visits a month. */
	visits: amount.nullable(),
	/** Measured by Search Console over the file's own period. */
	clicks: count.nullable(),
	impressions: count.nullable(),
});
export type RankedKeyword = z.infer<typeof rankedKeywordSchema>;

const month = z.string().regex(/^\d{4}-\d{2}$/);

const keywordMonthSchema = z.object({ month, total: count, topTen: count, visits: amount });
export type KeywordMonth = z.infer<typeof keywordMonthSchema>;

export const keywordDataSchema = z.object({
	version: z.literal(1),
	kind: z.literal("keywords"),
	/** Every keyword the site ranks for, which can be more than are listed. */
	total: count,
	topThree: count,
	topTen: count,
	visits: amount.nullable(),
	keywords: z.array(rankedKeywordSchema).max(MAX_KEYWORDS),
	history: z.array(keywordMonthSchema).max(60),
});
export type KeywordData = z.infer<typeof keywordDataSchema>;

const day = z.iso.date().nullable();

const backlinkSchema = z.object({
	url: z.string().max(2000),
	domain: z.string().max(255),
	title: z.string().max(500).nullable(),
	target: z.string().max(2000).nullable(),
	anchor: z.string().max(500).nullable(),
	/** Null when the source doesn't say. */
	dofollow: z.boolean().nullable(),
	/** 0 to 100, from the links the linking page has itself. */
	strength: z.number().min(0).max(100).nullable(),
	firstSeen: day,
	lastSeen: day,
	state: z.enum(["live", "new", "lost"]),
});
export type Backlink = z.infer<typeof backlinkSchema>;

const referringDomainSchema = z.object({
	domain: z.string().max(255),
	links: count,
	strength: z.number().min(0).max(100).nullable(),
	firstSeen: day,
});
export type ReferringDomain = z.infer<typeof referringDomainSchema>;

const anchorSchema = z.object({ text: z.string().max(500), links: count, domains: count });
export type AnchorText = z.infer<typeof anchorSchema>;

const linkMonthSchema = z.object({ month, gained: count, lost: count });
export type LinkMonth = z.infer<typeof linkMonthSchema>;

export const backlinkDataSchema = z.object({
	version: z.literal(1),
	kind: z.literal("backlinks"),
	/** Null when the source lists sites without their links. */
	total: count.nullable(),
	/** Every linking site, which can be more than are listed. */
	domains: count,
	strength: z.number().min(0).max(100).nullable(),
	links: z.array(backlinkSchema).max(MAX_LINKS),
	referringDomains: z.array(referringDomainSchema).max(MAX_DOMAINS),
	anchors: z.array(anchorSchema).max(MAX_ANCHORS),
	months: z.array(linkMonthSchema).max(60),
});
export type BacklinkData = z.infer<typeof backlinkDataSchema>;

export const searchDataSchema = z.discriminatedUnion("kind", [keywordDataSchema, backlinkDataSchema]);
export type SearchData = z.infer<typeof searchDataSchema>;

/**
 * The most a check costs at DataForSEO's list prices of December 2026: keywords pay per request and
 * per row, plus a one-off for the past year; backlinks are six requests.
 */
export const CHECK_COST_USD = { keywords: 0.08, keywordHistory: 0.14, backlinks: 0.2 } as const;
/** DataForSEO opens its Backlinks API only to accounts on this monthly minimum. */
export const BACKLINKS_MONTHLY_MINIMUM_USD = 100;

export type SearchProblem =
	"no_credentials" | "wrong_credentials" | "no_subscription" | "no_balance" | "unreachable" | "unknown";
