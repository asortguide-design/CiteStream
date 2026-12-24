export const CONTENT_FORMATS = ["comparison", "guide", "faq", "landing-page", "listicle"] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

/** More than this and one page can't answer them all. */
export const MAX_DRAFT_QUESTIONS = 5;

/** Pages the daily plan may write for one brand each day, and hold in all. */
export const MAX_PAGES_PER_DAY = 10;
export const MAX_QUEUED_PAGES = 200;

export type PlannedStatus = "queued" | "writing" | "done" | "failed";

export function suggestFormat(title: string): ContentFormat {
	if (/\b(vs\.?|versus|compar\w*|alternatives?)\b/i.test(title)) return "comparison";
	if (/\bfaqs?\b|\bquestions?\b/i.test(title)) return "faq";
	if (/\b(best|top)\b|\blist\b/i.test(title)) return "listicle";
	return "guide";
}

/** A Markdown link or image. Bounded, so a long run of unclosed brackets can't make it slow. */
export const LINK = /(!?)\[([^\]]{0,500})\]\(\s?<?([^\s)>]{1,2000})>?(?:\s"[^"]{0,300}")?\s?\)/g;
