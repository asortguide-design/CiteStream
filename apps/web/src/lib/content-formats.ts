export const CONTENT_FORMATS = ["comparison", "guide", "faq", "landing-page", "listicle"] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

export const CONTENT_STATUSES = ["draft", "review", "published"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

/** More than this and one page can't answer them all. */
export const MAX_DRAFT_QUESTIONS = 5;

export function suggestFormat(title: string): ContentFormat {
	if (/\b(vs\.?|versus|compar\w*|alternatives?)\b/i.test(title)) return "comparison";
	if (/\bfaqs?\b|\bquestions?\b/i.test(title)) return "faq";
	if (/\b(best|top)\b|\blist\b/i.test(title)) return "listicle";
	return "guide";
}

/** What the "new draft" form opens with, carried in the URL. */
export interface NewDraftSearch {
	new?: boolean;
	title?: string;
	/** Comma-joined prompt ids. */
	prompts?: string;
	format?: ContentFormat;
	note?: string;
	action?: string;
	/** The finding's key, for a draft started before it was put on the board. */
	finding?: string;
}

export function draftSearchFor(work: {
	title: string;
	detail?: string;
	promptIds: string[];
	actionId?: string;
	sourceKey?: string | null;
}): NewDraftSearch {
	return {
		new: true,
		title: work.title,
		prompts: work.promptIds.slice(0, MAX_DRAFT_QUESTIONS).join(",") || undefined,
		format: suggestFormat(work.title),
		note: work.detail || undefined,
		action: work.actionId,
		finding: work.actionId ? undefined : (work.sourceKey ?? undefined),
	};
}
