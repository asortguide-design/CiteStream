import type { ContentFormat, PlannedStatus } from "@workspace/lib/content/formats";
import { MAX_QUEUED_PAGES, suggestFormat } from "@workspace/lib/content/formats";
import { type AutopilotSettings, getAutopilotSettings } from "@workspace/lib/content/plan";
import { db } from "@workspace/lib/db/db";
import { brandActions, contentDrafts, plannedPages, prompts } from "@workspace/lib/db/schema";
import { and, desc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import type { ActionStatus } from "@/lib/action-board";
import { m } from "@/paraglide/messages";
import { ownedPromptIds } from "@/server/act-scope";

export interface PlannedPageSummary {
	id: string;
	status: PlannedStatus;
	format: ContentFormat;
	/** Null once the question is deleted. */
	question: string | null;
	fromSignal: boolean;
	draft: { id: string; title: string } | null;
}

export interface RaisedSignal {
	id: string;
	title: string;
	detail: string;
	status: ActionStatus;
	createdAt: Date;
}

export interface Autopilot {
	settings: AutopilotSettings;
	/** Being written, then waiting in the order they'll be written, then failed. */
	waiting: PlannedPageSummary[];
	/** Newest first. */
	written: PlannedPageSummary[];
	startedToday: number;
	signals: RaisedSignal[];
}

const WRITTEN_SHOWN = 10;
const SIGNALS_SHOWN = 10;

function readPages(brandId: string) {
	return db
		.select({
			id: plannedPages.id,
			status: sql<PlannedStatus>`${plannedPages.status}`,
			format: sql<ContentFormat>`${plannedPages.format}`,
			question: prompts.value,
			fromSignal: sql<boolean>`${plannedPages.actionId} IS NOT NULL`,
			draft: { id: contentDrafts.id, title: contentDrafts.title },
		})
		.from(plannedPages)
		.leftJoin(prompts, and(eq(prompts.id, sql`${plannedPages.promptIds}[1]`), eq(prompts.brandId, brandId)))
		.leftJoin(contentDrafts, eq(contentDrafts.id, plannedPages.draftId))
		.$dynamic();
}

export async function getAutopilot(brandId: string): Promise<Autopilot> {
	const own = eq(plannedPages.brandId, brandId);
	const [settings, waiting, written, startedToday, signals] = await Promise.all([
		getAutopilotSettings(brandId),
		readPages(brandId)
			.where(and(own, inArray(plannedPages.status, ["queued", "writing", "failed"])))
			.orderBy(
				sql`array_position(ARRAY['writing', 'queued', 'failed'], ${plannedPages.status})`,
				sql`${plannedPages.actionId} IS NULL`,
				plannedPages.createdAt,
				plannedPages.id,
			),
		readPages(brandId)
			.where(and(own, eq(plannedPages.status, "done"), isNotNull(plannedPages.draftId)))
			.orderBy(desc(plannedPages.startedAt))
			.limit(WRITTEN_SHOWN),
		db.$count(plannedPages, and(own, sql`${plannedPages.startedAt} >= date_trunc('day', now(), 'UTC')`)),
		db
			.select({
				id: brandActions.id,
				title: brandActions.title,
				detail: brandActions.detail,
				status: sql<ActionStatus>`${brandActions.status}`,
				createdAt: brandActions.createdAt,
			})
			.from(brandActions)
			.where(and(eq(brandActions.brandId, brandId), eq(brandActions.source, "signal")))
			.orderBy(desc(brandActions.createdAt))
			.limit(SIGNALS_SHOWN),
	]);
	return { settings, waiting, written, startedToday, signals };
}

/** One page for each question; those already waiting are left as they are. */
export async function queuePages(
	brandId: string,
	input: { promptIds: string[]; format: ContentFormat | null; note: string },
): Promise<{ added: number }> {
	const owned = await ownedPromptIds(brandId, input.promptIds);
	if (owned.length === 0) throw new Error(m.pick_a_question_first());
	const waiting = await db
		.select({ promptIds: plannedPages.promptIds })
		.from(plannedPages)
		.where(and(eq(plannedPages.brandId, brandId), inArray(plannedPages.status, ["queued", "writing"])));
	const taken = new Set(waiting.flatMap((page) => page.promptIds));
	const fresh = owned.filter((id) => !taken.has(id));
	if (fresh.length === 0) return { added: 0 };
	if (waiting.length + fresh.length > MAX_QUEUED_PAGES) throw new Error(m.plan_is_full({ max: MAX_QUEUED_PAGES }));

	const questions = await db
		.select({ id: prompts.id, value: prompts.value })
		.from(prompts)
		.where(inArray(prompts.id, fresh));
	const textOf = new Map(questions.map((question) => [question.id, question.value]));
	const queuedAt = Date.now();
	await db.insert(plannedPages).values(
		fresh.map((id, index) => ({
			brandId,
			promptIds: [id],
			format: input.format ?? suggestFormat(textOf.get(id) ?? ""),
			note: input.note,
			// A millisecond apart, so they're written in the order picked.
			createdAt: new Date(queuedAt + index),
		})),
	);
	return { added: fresh.length };
}

const ownWaiting = (brandId: string, pageId: string) =>
	and(
		eq(plannedPages.id, pageId),
		eq(plannedPages.brandId, brandId),
		or(eq(plannedPages.status, "queued"), eq(plannedPages.status, "failed")),
	);

export async function removePage(brandId: string, pageId: string): Promise<void> {
	await db.delete(plannedPages).where(ownWaiting(brandId, pageId));
}

export async function retryPage(brandId: string, pageId: string): Promise<void> {
	await db
		.update(plannedPages)
		.set({ status: "queued", attempts: 0, startedAt: null })
		.where(ownWaiting(brandId, pageId));
}
