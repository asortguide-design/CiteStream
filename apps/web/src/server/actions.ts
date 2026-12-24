import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ACTION_CATEGORIES, ACTION_PRIORITIES, ACTION_SOURCES, ACTION_STATUSES } from "@/lib/action-board";
import { requireBrandSession } from "@/lib/auth/helpers";
import {
	addFinding,
	type Board,
	createAction,
	deleteAction,
	loadActionKeys,
	loadBoard,
	moveAction,
	updateAction,
} from "@/server/actions-core";
import { recordActivity } from "@/server/activity";

const brandInput = z.object({ brandId: z.string() });
const actionInput = brandInput.extend({ actionId: z.uuid() });
const title = z.string().trim().min(1).max(200);
const detail = z.string().trim().max(4000);
const promptIds = z.array(z.uuid()).max(200);

const fieldsSchema = z.object({
	title,
	detail,
	category: z.enum(ACTION_CATEGORIES),
	priority: z.enum(ACTION_PRIORITIES),
	assigneeId: z.string().nullable(),
	dueOn: z.iso.date().nullable(),
	promptIds,
});

const findingSchema = z.object({
	title: z.string().trim().min(1),
	detail: z.string().trim().optional(),
	category: z.enum(ACTION_CATEGORIES),
	source: z.enum(ACTION_SOURCES),
	sourceKey: z.string().min(1).max(1000),
	priority: z.enum(ACTION_PRIORITIES).optional(),
	promptIds: promptIds.optional(),
});

export const getBoardFn = createServerFn({ method: "GET" })
	.validator(brandInput)
	.handler(async ({ data }): Promise<Board> => {
		await requireBrandSession(data.brandId);
		return loadBoard(data.brandId);
	});

export const getActionKeysFn = createServerFn({ method: "GET" })
	.validator(brandInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return loadActionKeys(data.brandId);
	});

export const addFindingFn = createServerFn({ method: "POST" })
	.validator(brandInput.extend({ finding: findingSchema }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const finding = {
			...data.finding,
			title: data.finding.title.slice(0, 200),
			detail: data.finding.detail?.slice(0, 4000),
		};
		const result = await addFinding(data.brandId, finding);
		if (result.created) {
			await recordActivity(session, { brandId: data.brandId, kind: "action.created", subject: finding.title });
		}
		return result;
	});

export const createActionFn = createServerFn({ method: "POST" })
	.validator(brandInput.extend({ fields: fieldsSchema }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const created = await createAction(data.brandId, data.fields);
		await recordActivity(session, { brandId: data.brandId, kind: "action.created", subject: data.fields.title });
		return created;
	});

export const updateActionFn = createServerFn({ method: "POST" })
	.validator(actionInput.extend({ fields: fieldsSchema }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		await updateAction(data.brandId, data.actionId, data.fields);
		await recordActivity(session, { brandId: data.brandId, kind: "action.updated", subject: data.fields.title });
	});

export const moveActionFn = createServerFn({ method: "POST" })
	.validator(actionInput.extend({ status: z.enum(ACTION_STATUSES) }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const moved = await moveAction(data.brandId, data.actionId, data.status);
		if (moved.changed) {
			const kind = moved.status === "done" ? "action.completed" : "action.updated";
			await recordActivity(session, { brandId: data.brandId, kind, subject: moved.title });
		}
	});

export const deleteActionFn = createServerFn({ method: "POST" })
	.validator(actionInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		await deleteAction(data.brandId, data.actionId);
	});
