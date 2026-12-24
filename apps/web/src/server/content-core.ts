import { randomUUID } from "node:crypto";
import { db } from "@workspace/lib/db/db";
import { brandActions, brandFacts, brands, competitors, contentDrafts, prompts } from "@workspace/lib/db/schema";
import { runStructuredCompletionPrompt } from "@workspace/lib/onboarding";
import { getWebsiteExcerpt } from "@workspace/lib/website-excerpt";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { ActionStatus } from "@/lib/action-board";
import { type ContentFormat, type ContentStatus, MAX_DRAFT_QUESTIONS } from "@/lib/content-formats";
import {
	type DraftBrief,
	type DraftGrounding,
	draftPrompt,
	type GeneratedDraft,
	generatedDraftSchema,
	groundDraft,
} from "@/lib/content-prompt";
import { countWords, findGaps } from "@/lib/content-text";
import { getLatestAnswers, getPageCitations, type PageCitations } from "@/lib/page-reads";
import { getPerPromptCitationPages } from "@/lib/rollup-read";
import { m } from "@/paraglide/messages";
import { ownedPromptIds } from "@/server/act-scope";

export interface DraftSummary {
	id: string;
	title: string;
	format: ContentFormat;
	status: ContentStatus;
	promptIds: string[];
	publishedUrl: string | null;
	updatedAt: Date;
	words: number;
	gaps: number;
	/** Null until it's published. */
	citations: PageCitations | null;
}

export interface Draft extends Omit<DraftSummary, "words" | "gaps"> {
	body: string;
	brief: DraftBrief | null;
	model: string | null;
	action: { id: string; title: string; status: ActionStatus } | null;
	/** Identifies the title and body as last saved, so a save can't bury someone else's. */
	version: string;
}

export interface DraftInput {
	title: string;
	format: ContentFormat;
	promptIds: string[];
	note: string;
	actionId?: string;
	/** The finding's key, when the draft was started from one. */
	finding?: string;
}

const version = sql<string>`md5(${contentDrafts.title} || E'\n' || ${contentDrafts.body})`;

const ownDraft = (brandId: string, draftId: string) =>
	and(eq(contentDrafts.id, draftId), eq(contentDrafts.brandId, brandId));

export async function listDrafts(brandId: string): Promise<DraftSummary[]> {
	const rows = await db
		.select()
		.from(contentDrafts)
		.where(eq(contentDrafts.brandId, brandId))
		.orderBy(desc(contentDrafts.updatedAt));
	const live = rows.flatMap((row) => (row.status === "published" && row.publishedUrl ? row.publishedUrl : []));
	const citations = await getPageCitations(brandId, live);
	return rows.map(({ id, title, format, status, promptIds, publishedUrl, updatedAt, body }) => ({
		id,
		title,
		format: format as ContentFormat,
		status: status as ContentStatus,
		promptIds,
		publishedUrl,
		updatedAt,
		words: countWords(body),
		gaps: findGaps(body).length,
		citations: (status === "published" && publishedUrl && citations.get(publishedUrl)) || null,
	}));
}

export async function getDraft(brandId: string, draftId: string): Promise<Draft | null> {
	const [row] = await db
		.select({
			draft: contentDrafts,
			version,
			action: { id: brandActions.id, title: brandActions.title, status: brandActions.status },
		})
		.from(contentDrafts)
		.leftJoin(brandActions, and(eq(brandActions.id, contentDrafts.actionId), eq(brandActions.brandId, brandId)))
		.where(ownDraft(brandId, draftId));
	if (!row) return null;
	const { draft } = row;
	const live = draft.status === "published" ? draft.publishedUrl : null;
	return {
		id: draft.id,
		title: draft.title,
		format: draft.format as ContentFormat,
		status: draft.status as ContentStatus,
		promptIds: draft.promptIds,
		publishedUrl: draft.publishedUrl,
		updatedAt: draft.updatedAt,
		body: draft.body,
		brief: draft.brief as DraftBrief | null,
		model: draft.model,
		action: row.action && { ...row.action, status: row.action.status as ActionStatus },
		version: row.version,
		citations: live ? ((await getPageCitations(brandId, [live])).get(live) ?? null) : null,
	};
}

export const countFacts = (brandId: string) => db.$count(brandFacts, eq(brandFacts.brandId, brandId));

async function linkedActionId(brandId: string, { actionId, finding }: DraftInput): Promise<string | null> {
	const match = actionId ? eq(brandActions.id, actionId) : finding && eq(brandActions.sourceKey, finding);
	if (!match) return null;
	const [action] = await db
		.select({ id: brandActions.id })
		.from(brandActions)
		.where(and(eq(brandActions.brandId, brandId), match));
	return action?.id ?? null;
}

async function insertDraft(
	brandId: string,
	input: DraftInput,
	content: { title: string; body: string; brief: DraftBrief | null; model: string | null },
): Promise<{ id: string; title: string }> {
	const [actionId, promptIds] = await Promise.all([
		linkedActionId(brandId, input),
		ownedPromptIds(brandId, input.promptIds),
	]);
	const id = randomUUID();
	await db.insert(contentDrafts).values({ id, brandId, actionId, promptIds, format: input.format, ...content });
	return { id, title: content.title };
}

export function createBlankDraft(brandId: string, input: DraftInput) {
	const brief = input.note ? { audience: "", angle: "", mustCover: [], sources: [], note: input.note } : null;
	return insertDraft(brandId, input, { title: input.title || m.untitled_draft(), body: "", brief, model: null });
}

const ANSWERS_PER_QUESTION = 3;
const ANSWER_CHARS = 1800;
const WEBSITE_CHARS = 8000;
const WEBSITE_TIMEOUT_MS = 12_000;
const MAX_CITED_PAGES = 12;

/** The page still gets written, with more gaps, when the site is slow or down. */
async function websiteText(url: string): Promise<string> {
	const timeout = new Promise<string>((resolve) => setTimeout(resolve, WEBSITE_TIMEOUT_MS, ""));
	const text = await Promise.race([getWebsiteExcerpt(url).catch(() => ""), timeout]);
	return text.slice(0, WEBSITE_CHARS);
}

async function gatherGrounding(brandId: string, promptIds: string[]): Promise<DraftGrounding> {
	const [[brand], rivals, facts, questions, answers, pages] = await Promise.all([
		db.select({ name: brands.name, website: brands.website }).from(brands).where(eq(brands.id, brandId)),
		db.select({ name: competitors.name }).from(competitors).where(eq(competitors.brandId, brandId)),
		db
			.select({ topic: brandFacts.topic, statement: brandFacts.statement, sourceUrl: brandFacts.sourceUrl })
			.from(brandFacts)
			.where(eq(brandFacts.brandId, brandId)),
		db
			.select({ id: prompts.id, text: prompts.value })
			.from(prompts)
			.where(and(eq(prompts.brandId, brandId), inArray(prompts.id, promptIds))),
		getLatestAnswers(brandId, promptIds, ANSWERS_PER_QUESTION),
		getPerPromptCitationPages({
			brandId,
			promptIds,
			from: new Date(Date.now() - 30 * 86_400_000).toISOString(),
			to: null,
			timezone: "UTC",
		}),
	]);
	const byUrl = new Map(pages.sort((a, b) => b.count - a.count).map(({ url, title }) => [url, { url, title }]));
	return {
		brand,
		rivals: rivals.map((rival) => rival.name),
		facts,
		website: await websiteText(brand.website),
		questions: questions.map(({ id, text }) => ({
			text,
			answers: answers.filter((a) => a.prompt_id === id).map((a) => a.text_content.slice(0, ANSWER_CHARS)),
		})),
		citedPages: [...byUrl.values()].slice(0, MAX_CITED_PAGES),
	};
}

const MAX_ATTEMPTS = 2;

async function complete(prompt: string): Promise<{ draft: GeneratedDraft; model: string | null }> {
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		try {
			const result = await runStructuredCompletionPrompt(prompt, generatedDraftSchema);
			return { draft: generatedDraftSchema.parse(result.object), model: result.modelVersion ?? null };
		} catch (error) {
			console.warn(`[content] draft generation failed (attempt ${attempt}/${MAX_ATTEMPTS}):`, error);
		}
	}
	throw new Error(m.couldnt_write_draft());
}

export async function generateDraft(brandId: string, input: DraftInput) {
	const promptIds = (await ownedPromptIds(brandId, input.promptIds)).slice(0, MAX_DRAFT_QUESTIONS);
	if (promptIds.length === 0) throw new Error(m.pick_a_question_first());
	const grounding = await gatherGrounding(brandId, promptIds);
	const { draft, model } = await complete(draftPrompt(input, grounding));
	const { title, body, brief } = groundDraft(draft, grounding);
	return insertDraft(brandId, input, { title, body, brief: { ...brief, note: input.note || undefined }, model });
}

export type SaveResult = { saved: true; version: string } | { saved: false };

/** Refuses, rather than overwrites, when the draft changed since `expected`; null overwrites regardless. */
export async function saveDraft(
	brandId: string,
	draftId: string,
	text: { title: string; body: string },
	expected: string | null,
): Promise<SaveResult> {
	const [row] = await db
		.update(contentDrafts)
		.set(text)
		.where(and(ownDraft(brandId, draftId), expected === null ? undefined : eq(version, expected)))
		.returning({ version });
	if (row) return { saved: true, version: row.version };
	const [exists] = await db.select({ id: contentDrafts.id }).from(contentDrafts).where(ownDraft(brandId, draftId));
	if (!exists) throw new Error(m.draft_not_found());
	return { saved: false };
}

export async function setDraftStatus(
	brandId: string,
	draftId: string,
	status: ContentStatus,
	publishedUrl?: string,
): Promise<{ title: string; actionId: string | null }> {
	const [row] = await db
		.update(contentDrafts)
		.set(publishedUrl === undefined ? { status } : { status, publishedUrl })
		.where(ownDraft(brandId, draftId))
		.returning({ title: contentDrafts.title, actionId: contentDrafts.actionId });
	if (!row) throw new Error(m.draft_not_found());
	return row;
}

export async function setDraftFormat(brandId: string, draftId: string, format: ContentFormat): Promise<void> {
	await db.update(contentDrafts).set({ format }).where(ownDraft(brandId, draftId));
}

export async function deleteDraft(brandId: string, draftId: string): Promise<void> {
	await db.delete(contentDrafts).where(ownDraft(brandId, draftId));
}
