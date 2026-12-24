import * as Sentry from "@sentry/node";
import { releaseStalledPages, saveAutopilotSettings, writeDuePages } from "@workspace/lib/content/plan";
import { db } from "@workspace/lib/db/db";
import { autopilotSettings, brands } from "@workspace/lib/db/schema";
import { readWaitingDocuments } from "@workspace/lib/library/read";
import { raiseSignals } from "@workspace/lib/signals";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";

export const AUTOPILOT_QUEUES = {
	pages: { name: "write-planned-pages", cron: "*/10 * * * *" },
	library: { name: "read-library", cron: "* * * * *" },
	signals: { name: "check-signals", cron: "20 * * * *" },
} as const;

// Under the queue's 30-minute expiry, with room for the page or document in hand when it runs out.
const JOB_BUDGET_MS = 20 * 60_000;
/** Just under a day, so an hourly check doesn't drift later every day. */
const CHECK_EVERY_HOURS = 23;

export async function writePagesJob(): Promise<void> {
	await releaseStalledPages();
	const { written, failed } = await writeDuePages(JOB_BUDGET_MS);
	if (written + failed > 0) console.log(`[autopilot] ${written} pages written, ${failed} failed`);
}

export async function readLibraryJob(): Promise<void> {
	const { read, failed } = await readWaitingDocuments(JOB_BUDGET_MS);
	if (read + failed > 0) console.log(`[library] ${read} documents read, ${failed} failed`);
}

export async function checkSignalsJob(): Promise<void> {
	const due = await db
		.select({ id: brands.id })
		.from(brands)
		.leftJoin(autopilotSettings, eq(autopilotSettings.brandId, brands.id))
		.where(
			and(
				eq(brands.enabled, true),
				eq(brands.onboarded, true),
				sql`coalesce(${autopilotSettings.signalsOn}, true)`,
				or(
					isNull(autopilotSettings.signalsCheckedAt),
					lt(autopilotSettings.signalsCheckedAt, new Date(Date.now() - CHECK_EVERY_HOURS * 3_600_000)),
				),
			),
		);
	for (const { id } of due) {
		// One brand's failure must not keep the others from being checked.
		try {
			const { raised, queued } = await raiseSignals(id);
			await saveAutopilotSettings(id, { signalsCheckedAt: new Date() });
			if (raised > 0) console.log(`[autopilot] ${raised} signals for ${id}, ${queued} pages queued`);
		} catch (error) {
			console.error(`[autopilot] checking signals for ${id} failed:`, error);
			Sentry.captureException(error);
		}
	}
}
