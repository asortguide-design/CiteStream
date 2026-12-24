export const ACTION_CATEGORIES = [
	"creation",
	"existing-content",
	"outreach",
	"social",
	"technical",
	"accuracy",
] as const;
export type ActionCategory = (typeof ACTION_CATEGORIES)[number];

export const ACTION_SOURCES = [
	"opportunity",
	"site-health",
	"fact-check",
	"outreach",
	"change",
	"search",
	"signal",
] as const;
export type ActionSource = (typeof ACTION_SOURCES)[number];

export const ACTION_STATUSES = ["todo", "doing", "done", "dismissed"] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];
export const BOARD_COLUMNS = ["todo", "doing", "done"] as const satisfies readonly ActionStatus[];
export type BoardColumn = (typeof BOARD_COLUMNS)[number];

export const ACTION_PRIORITIES = ["high", "medium", "low"] as const;
export type ActionPriority = (typeof ACTION_PRIORITIES)[number];

export interface ActionTiming {
	status: ActionStatus;
	startedAt: Date | null;
	completedAt: Date | null;
}

export interface StatusChange extends ActionTiming {
	/** Keep what was measured, measure it afresh from `startedAt`, or forget it. */
	baseline: "keep" | "measure" | "clear";
}

/**
 * Reopening finished work keeps its original starting point; sending it back to
 * To Do forgets it, so the next start is measured from that start.
 */
export function changeStatus(current: ActionTiming, status: ActionStatus, now: Date): StatusChange {
	if (status === current.status) return { ...current, baseline: "keep" };
	if (status === "todo") return { status, startedAt: null, completedAt: null, baseline: "clear" };
	if (status === "dismissed") return { status, startedAt: current.startedAt, completedAt: null, baseline: "keep" };
	return {
		status,
		startedAt: current.startedAt ?? now,
		completedAt: status === "done" ? now : null,
		baseline: current.startedAt ? "keep" : "measure",
	};
}

interface Sortable {
	status: ActionStatus;
	priority: ActionPriority;
	dueOn: string | null;
	completedAt: Date | null;
	createdAt: Date;
}

const byNullable = <T>(a: T | null, b: T | null, compare: (a: T, b: T) => number) => {
	if (a === null || b === null) return Number(a === null) - Number(b === null);
	return compare(a, b);
};

/** Finished work reads newest first; the rest by priority, then what's due soonest. */
export function compareActions(a: Sortable, b: Sortable): number {
	if (a.status === "done" && b.status === "done") {
		return byNullable(a.completedAt, b.completedAt, (x, y) => y.getTime() - x.getTime());
	}
	return (
		ACTION_PRIORITIES.indexOf(a.priority) - ACTION_PRIORITIES.indexOf(b.priority) ||
		byNullable(a.dueOn, b.dueOn, (x, y) => x.localeCompare(y)) ||
		b.createdAt.getTime() - a.createdAt.getTime()
	);
}

/** Days are `YYYY-MM-DD`, so they compare as text. */
export function isOverdue(action: { status: ActionStatus; dueOn: string | null }, today: string): boolean {
	return action.dueOn !== null && action.dueOn < today && (action.status === "todo" || action.status === "doing");
}
