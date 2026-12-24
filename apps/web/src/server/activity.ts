import { db } from "@workspace/lib/db/db";
import type { DbConnection } from "@workspace/lib/db/db-connection";
import { activityLog } from "@workspace/lib/db/schema";

export const ACTIVITY_KINDS = [
	"action.created",
	"action.updated",
	"action.completed",
	"content.created",
	"content.published",
	"content.planned",
	"content.sent",
	"content.connected",
	"content.disconnected",
	"outreach.added",
	"outreach.updated",
	"persona.created",
	"persona.deleted",
	"fact.created",
	"fact.updated",
	"fact.deleted",
	"finding.reviewed",
	"site.audited",
	"report.shared",
	"report.revoked",
	"value.updated",
	"traffic.connected",
	"traffic.disconnected",
	"traffic.imported",
	"keywords.checked",
	"keywords.imported",
	"backlinks.checked",
	"backlinks.imported",
	"search.connected",
	"search.disconnected",
	"search.source_on",
	"search.source_off",
	"competitors.updated",
	"prompts.updated",
	"brand.updated",
] as const;

export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

interface Actor {
	user: { id: string; name?: string; email?: string };
}

/** An entry that fails to save must not undo or report as failed the change it describes. */
export async function recordActivity(
	session: Actor,
	entry: { brandId: string; kind: ActivityKind; subject: string },
	conn: DbConnection = db,
): Promise<void> {
	try {
		await conn.insert(activityLog).values({
			...entry,
			userId: session.user.id,
			actorName: session.user.name || session.user.email || "Unknown",
		});
	} catch (error) {
		console.error("[activity] entry not saved", { brandId: entry.brandId, kind: entry.kind, error });
	}
}
