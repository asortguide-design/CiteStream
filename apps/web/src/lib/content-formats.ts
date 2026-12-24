import { type ContentFormat, MAX_DRAFT_QUESTIONS, suggestFormat } from "@workspace/lib/content/formats";

export const CONTENT_STATUSES = ["draft", "review", "published"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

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
