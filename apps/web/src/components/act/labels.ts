import type { ContentFormat } from "@workspace/lib/content/formats";
import type { ActionCategory, ActionPriority, ActionSource, ActionStatus } from "@/lib/action-board";
import type { ContentStatus } from "@/lib/content-formats";
import { dateFormatter } from "@/lib/date-formatter";
import type { OutreachStatus } from "@/lib/outreach-board";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

export const CATEGORY_LABELS: Record<ActionCategory, () => string> = {
	creation: m.creation,
	"existing-content": m.existing_content,
	outreach: m.outreach,
	social: m.social,
	technical: m.technical,
	accuracy: m.accuracy,
};

export const STATUS_LABELS: Record<ActionStatus, () => string> = {
	todo: m.todo,
	doing: m.doing,
	done: m.done,
	dismissed: m.dismissed,
};

export const PRIORITY_LABELS: Record<ActionPriority, () => string> = { high: m.high, medium: m.medium, low: m.low };

export const SOURCE_LABELS: Record<ActionSource, () => string> = {
	opportunity: m.opportunities,
	"site-health": m.site_health,
	"fact-check": m.fact_check,
	outreach: m.outreach,
	change: m.what_changed,
	search: m.stage_search,
	signal: m.signals,
};

export const formatRate = (rate: number) =>
	new Intl.NumberFormat(getLocale(), { style: "percent", maximumFractionDigits: 0 }).format(rate);

export const formatDay = (date: Date | string) =>
	dateFormatter({ day: "numeric", month: "short" }).format(new Date(date));

/** A stored calendar day, which no timezone should move. */
export const formatDueDay = (day: string) =>
	dateFormatter({ day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

export const FORMAT_LABELS: Record<ContentFormat, () => string> = {
	comparison: m.format_comparison,
	guide: m.format_guide,
	faq: m.format_faq,
	"landing-page": m.format_landing_page,
	listicle: m.format_listicle,
};

export const CONTENT_STATUS_LABELS: Record<ContentStatus, () => string> = {
	draft: m.draft_status,
	review: m.in_review,
	published: m.published,
};

export const OUTREACH_LABELS: Record<OutreachStatus, () => string> = {
	shortlisted: m.outreach_shortlisted,
	contacted: m.outreach_contacted,
	replied: m.outreach_replied,
	won: m.outreach_won,
	declined: m.outreach_declined,
};
