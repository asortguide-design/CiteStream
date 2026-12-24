/** The daily plan: pages queued for the worker, which writes a few per brand each day (UTC). */
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "../db/db";
import { autopilotSettings, contentDrafts, plannedPages, prompts } from "../db/schema";
import type { ContentFormat } from "./formats";
import { type WrittenDraft, writeDraft } from "./write";

const MAX_ATTEMPTS = 2;
/** Longer than one page can take, so only a worker that stopped halfway leaves one this old. */
const STALLED_AFTER_MS = 30 * 60_000;

const DEFAULTS = { planOn: true, pagesPerDay: 2, signalsOn: true, signalDrafts: false, signalsCheckedAt: null };

export async function getAutopilotSettings(brandId: string) {
	const [row] = await db.select().from(autopilotSettings).where(eq(autopilotSettings.brandId, brandId));
	return row ?? DEFAULTS;
}

export type AutopilotSettings = Awaited<ReturnType<typeof getAutopilotSettings>>;

export async function saveAutopilotSettings(brandId: string, change: Partial<AutopilotSettings>): Promise<void> {
	await db
		.insert(autopilotSettings)
		.values({ brandId, ...change })
		.onConflictDoUpdate({ target: autopilotSettings.brandId, set: { ...change, updatedAt: new Date() } });
}

type PlannedPage = typeof plannedPages.$inferSelect;

/** The next page due, now marked as being written. Pages that answer a signal go first. */
async function claimPage(): Promise<PlannedPage | null> {
	const [claimed] = await db
		.update(plannedPages)
		.set({ status: "writing", startedAt: new Date(), attempts: sql`${plannedPages.attempts} + 1` })
		.where(
			eq(
				plannedPages.id,
				sql`(
					SELECT page.id
					FROM planned_pages page
					JOIN brands ON brands.id = page.brand_id AND brands.enabled
					LEFT JOIN autopilot_settings settings ON settings.brand_id = page.brand_id
					WHERE page.status = 'queued'
						AND coalesce(settings.plan_on, ${DEFAULTS.planOn})
						AND (
							SELECT count(*)
							FROM planned_pages today
							WHERE today.brand_id = page.brand_id
								AND today.started_at >= date_trunc('day', now(), 'UTC')
						) < coalesce(settings.pages_per_day, ${DEFAULTS.pagesPerDay})
					ORDER BY page.action_id IS NULL, page.created_at, page.id
					LIMIT 1
					FOR UPDATE OF page SKIP LOCKED
				)`,
			),
		)
		.returning();
	return claimed ?? null;
}

const release = sql`CASE WHEN ${plannedPages.attempts} < ${MAX_ATTEMPTS} THEN 'queued' ELSE 'failed' END`;

/** Back in the queue for another try, or marked failed when it has had its tries. */
const releasePage = (pageId: string) =>
	db
		.update(plannedPages)
		.set({
			status: release,
			startedAt: sql`CASE WHEN ${plannedPages.attempts} < ${MAX_ATTEMPTS} THEN NULL ELSE ${plannedPages.startedAt} END`,
		})
		.where(and(eq(plannedPages.id, pageId), eq(plannedPages.status, "writing")));

async function saveWritten(page: PlannedPage, promptIds: string[], written: WrittenDraft): Promise<void> {
	await db.transaction(async (tx) => {
		const [draft] = await tx
			.insert(contentDrafts)
			.values({ brandId: page.brandId, actionId: page.actionId, promptIds, format: page.format, ...written })
			.returning({ id: contentDrafts.id });
		await tx.update(plannedPages).set({ status: "done", draftId: draft.id }).where(eq(plannedPages.id, page.id));
	});
}

async function writePage(page: PlannedPage): Promise<boolean> {
	const asked = await db
		.select({ id: prompts.id })
		.from(prompts)
		.where(and(eq(prompts.brandId, page.brandId), inArray(prompts.id, page.promptIds)));
	// Its questions were deleted while it waited, so there's nothing left to write.
	if (asked.length === 0) {
		await db.delete(plannedPages).where(eq(plannedPages.id, page.id));
		return false;
	}
	const promptIds = asked.map((prompt) => prompt.id);
	const request = { title: "", format: page.format as ContentFormat, note: page.note };
	await saveWritten(page, promptIds, await writeDraft(page.brandId, promptIds, request));
	return true;
}

export async function releaseStalledPages(now = new Date()): Promise<void> {
	const stalled = await db
		.select({ id: plannedPages.id })
		.from(plannedPages)
		.where(
			and(eq(plannedPages.status, "writing"), lt(plannedPages.startedAt, new Date(now.getTime() - STALLED_AFTER_MS))),
		);
	for (const { id } of stalled) await releasePage(id);
}

/** Writes pages one at a time until none is due or the time is up. */
export async function writeDuePages(budgetMs: number): Promise<{ written: number; failed: number }> {
	const until = Date.now() + budgetMs;
	let written = 0;
	let failed = 0;
	while (Date.now() < until) {
		const page = await claimPage();
		if (!page) break;
		try {
			if (await writePage(page)) written++;
		} catch (error) {
			failed++;
			console.error(`[autopilot] page ${page.id} not written:`, error);
			await releasePage(page.id);
		}
	}
	return { written, failed };
}
