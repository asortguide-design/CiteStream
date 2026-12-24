import { m } from "@/paraglide/messages";
import type { ActivityKind } from "@/server/activity";

/** What the person did, to be read right after their name and before what they did it to. */
export const ACTIVITY_TEXT: Record<ActivityKind, () => string> = {
	"action.created": m.did_add_action,
	"action.updated": m.did_update_action,
	"action.completed": m.did_complete_action,
	"content.created": m.did_create_content,
	"content.published": m.did_publish_content,
	"content.planned": m.did_plan_content,
	"content.sent": m.did_send_content,
	"content.connected": m.did_connect_wordpress,
	"content.disconnected": m.did_disconnect_wordpress,
	"outreach.added": m.did_add_outreach,
	"outreach.updated": m.did_update_outreach,
	"persona.created": m.did_create_persona,
	"persona.deleted": m.did_delete_persona,
	"fact.created": m.did_create_fact,
	"fact.updated": m.did_update_fact,
	"fact.deleted": m.did_delete_fact,
	"finding.reviewed": m.did_review_finding,
	"site.audited": m.did_audit_site,
	"report.shared": m.did_share_report,
	"report.revoked": m.did_revoke_report,
	"value.updated": m.did_update_value,
	"traffic.connected": m.did_connect_traffic,
	"traffic.disconnected": m.did_disconnect_traffic,
	"traffic.imported": m.did_import_traffic,
	"keywords.checked": m.did_check_keywords,
	"keywords.imported": m.did_import_keywords,
	"backlinks.checked": m.did_check_backlinks,
	"backlinks.imported": m.did_import_backlinks,
	"search.connected": m.did_connect_search,
	"search.disconnected": m.did_disconnect_search,
	"search.source_on": m.did_turn_on_source,
	"search.source_off": m.did_turn_off_source,
	"competitors.updated": m.did_update_competitors,
	"prompts.updated": m.did_update_prompts,
	"brand.updated": m.did_update_brand,
};

export function activityText(kind: string): string {
	return kind in ACTIVITY_TEXT ? ACTIVITY_TEXT[kind as ActivityKind]() : m.did_something();
}

export const ACTIVITY_AREAS = {
	action: m.action_board,
	content: m.content_studio,
	outreach: m.outreach,
	persona: m.personas,
	fact: m.knowledge_base,
	finding: m.fact_check,
	site: m.site_health,
	report: m.reports,
	value: m.prompt_value,
	traffic: m.ai_traffic,
	keywords: m.keywords,
	backlinks: m.backlinks,
	search: m.data_sources,
	competitors: m.competitors,
	prompts: m.prompts,
	brand: m.brand_details,
} as const;

/** Entries in their given order, split where the reader's calendar day changes. */
export function groupByDay<T extends { createdAt: string }>(
	entries: T[],
	dayOf: (iso: string) => string,
): { day: string; entries: T[] }[] {
	const groups: { day: string; entries: T[] }[] = [];
	for (const entry of entries) {
		const day = dayOf(entry.createdAt);
		const current = groups.at(-1);
		if (current?.day === day) current.entries.push(entry);
		else groups.push({ day, entries: [entry] });
	}
	return groups;
}
