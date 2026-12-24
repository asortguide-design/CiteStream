import { db } from "@workspace/lib/db/db";
import { type BrandAction, brandActions, user } from "@workspace/lib/db/schema";
import { and, eq, getTableColumns, isNotNull } from "drizzle-orm";
import {
	type ActionCategory,
	type ActionPriority,
	type ActionSource,
	type ActionStatus,
	changeStatus,
} from "@/lib/action-board";
import { type Lift, measureLift, rateOf } from "@/lib/lift";
import { getAnswersBefore, getAnswersSinceDone } from "@/lib/mentions-read";
import { m } from "@/paraglide/messages";
import { type BrandMember, listBrandMembers, ownedPromptIds } from "@/server/act-scope";

export interface BoardAction extends Omit<BrandAction, "category" | "priority" | "status"> {
	category: ActionCategory;
	priority: ActionPriority;
	status: ActionStatus;
	assigneeName: string | null;
	/** Only on finished work. */
	lift: Lift | null;
}

export interface Board {
	actions: BoardAction[];
	members: BrandMember[];
}

export interface Finding {
	title: string;
	detail?: string;
	category: ActionCategory;
	source: ActionSource;
	sourceKey: string;
	priority?: ActionPriority;
	promptIds?: string[];
}

export interface ActionFields {
	title: string;
	detail: string;
	category: ActionCategory;
	priority: ActionPriority;
	assigneeId: string | null;
	dueOn: string | null;
	promptIds: string[];
}

const NO_ANSWERS = { runs: 0, mentioned: 0 };

export async function loadBoard(brandId: string): Promise<Board> {
	const [rows, members, sinceDone] = await Promise.all([
		db
			.select({ ...getTableColumns(brandActions), assigneeName: user.name })
			.from(brandActions)
			.leftJoin(user, eq(user.id, brandActions.assigneeId))
			.where(eq(brandActions.brandId, brandId)),
		listBrandMembers(brandId),
		getAnswersSinceDone(brandId),
	]);
	const actions = rows.map((row) => {
		const action = row as Omit<BoardAction, "lift">;
		const lift =
			action.status === "done"
				? measureLift(
						action.promptIds.length,
						{ rate: action.baselineVisibility, runs: action.baselineRuns },
						sinceDone.get(action.id) ?? NO_ANSWERS,
					)
				: null;
		return { ...action, lift };
	});
	return { actions, members };
}

/** Finding key to the action it became. */
export async function loadActionKeys(brandId: string): Promise<Record<string, { id: string; status: ActionStatus }>> {
	const rows = await db
		.select({ id: brandActions.id, status: brandActions.status, sourceKey: brandActions.sourceKey })
		.from(brandActions)
		.where(and(eq(brandActions.brandId, brandId), isNotNull(brandActions.sourceKey)));
	return Object.fromEntries(rows.map((row) => [row.sourceKey, { id: row.id, status: row.status as ActionStatus }]));
}

export async function addFinding(brandId: string, finding: Finding): Promise<{ id: string; created: boolean }> {
	const promptIds = await ownedPromptIds(brandId, finding.promptIds ?? []);
	const [created] = await db
		.insert(brandActions)
		.values({ ...finding, brandId, promptIds })
		.onConflictDoNothing({ target: [brandActions.brandId, brandActions.sourceKey] })
		.returning({ id: brandActions.id });
	if (created) return { id: created.id, created: true };
	const [existing] = await db
		.select({ id: brandActions.id })
		.from(brandActions)
		.where(and(eq(brandActions.brandId, brandId), eq(brandActions.sourceKey, finding.sourceKey)));
	if (!existing) throw new Error(m.action_not_found());
	return { id: existing.id, created: false };
}

async function checkedFields(brandId: string, fields: ActionFields, keepAssignee: string | null) {
	if (fields.assigneeId && fields.assigneeId !== keepAssignee) {
		const members = await listBrandMembers(brandId);
		if (!members.some((candidate) => candidate.id === fields.assigneeId)) throw new Error(m.assignee_not_on_team());
	}
	return { ...fields, promptIds: await ownedPromptIds(brandId, fields.promptIds) };
}

export async function createAction(brandId: string, fields: ActionFields): Promise<{ id: string }> {
	const [created] = await db
		.insert(brandActions)
		.values({ ...(await checkedFields(brandId, fields, null)), brandId })
		.returning({ id: brandActions.id });
	return created;
}

async function requireAction(brandId: string, actionId: string): Promise<BrandAction> {
	const [action] = await db
		.select()
		.from(brandActions)
		.where(and(eq(brandActions.id, actionId), eq(brandActions.brandId, brandId)));
	if (!action) throw new Error(m.action_not_found());
	return action;
}

const NO_BASELINE = { baselineVisibility: null, baselineRuns: null };

async function baselineAt(brandId: string, promptIds: string[], startedAt: Date) {
	const before = await getAnswersBefore(brandId, promptIds, startedAt);
	return { baselineVisibility: rateOf(before), baselineRuns: before.runs };
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

/** A baseline describes the linked prompts, so linking others measures them over the same 30 days. */
export async function updateAction(brandId: string, actionId: string, fields: ActionFields): Promise<void> {
	const action = await requireAction(brandId, actionId);
	const checked = await checkedFields(brandId, fields, action.assigneeId);
	const baseline =
		action.startedAt && !sameIds(action.promptIds, checked.promptIds)
			? await baselineAt(brandId, checked.promptIds, action.startedAt)
			: {};
	await db
		.update(brandActions)
		.set({ ...checked, ...baseline })
		.where(and(eq(brandActions.id, actionId), eq(brandActions.brandId, brandId)));
}

export async function moveAction(
	brandId: string,
	actionId: string,
	status: ActionStatus,
	now = new Date(),
): Promise<{ title: string; status: ActionStatus; changed: boolean }> {
	const action = await requireAction(brandId, actionId);
	const from = { status: action.status as ActionStatus, startedAt: action.startedAt, completedAt: action.completedAt };
	const { baseline, ...timing } = changeStatus(from, status, now);
	let measured = {};
	if (baseline === "clear") measured = NO_BASELINE;
	if (baseline === "measure") measured = await baselineAt(brandId, action.promptIds, timing.startedAt ?? now);
	await db
		.update(brandActions)
		.set({ ...timing, ...measured })
		.where(and(eq(brandActions.id, actionId), eq(brandActions.brandId, brandId)));
	return { title: action.title, status, changed: status !== from.status };
}

export async function deleteAction(brandId: string, actionId: string): Promise<void> {
	await db.delete(brandActions).where(and(eq(brandActions.id, actionId), eq(brandActions.brandId, brandId)));
}
