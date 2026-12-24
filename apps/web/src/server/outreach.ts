import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { OUTREACH_STATUSES } from "@/lib/outreach-board";
import { recordActivity } from "@/server/activity";
import {
	addTarget,
	deleteTarget,
	draftPitch,
	listPagesToWin,
	listTargets,
	setTargetStatus,
	updateTarget,
} from "@/server/outreach-core";

const brandInput = z.object({ brandId: z.string() });
const targetInput = brandInput.extend({ targetId: z.uuid() });
const optional = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullable()
		.transform((value) => value || null);
const notes = z.string().trim().max(4000);

export const listPagesToWinFn = createServerFn({ method: "GET" })
	.validator(brandInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return listPagesToWin(data.brandId);
	});

export const listTargetsFn = createServerFn({ method: "GET" })
	.validator(brandInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return listTargets(data.brandId);
	});

export const addTargetFn = createServerFn({ method: "POST" })
	.validator(brandInput.extend({ url: z.url({ protocol: /^https?$/ }).max(2000), title: optional(500) }))
	.handler(async ({ data: { brandId, url, title } }) => {
		const session = await requireBrandSession(brandId);
		const result = await addTarget(brandId, { url, title });
		if (result.created) await recordActivity(session, { brandId, kind: "outreach.added", subject: title ?? url });
		return result;
	});

export const updateTargetFn = createServerFn({ method: "POST" })
	.validator(
		targetInput.extend({
			fields: z.object({
				contactName: optional(200),
				contactEmail: z.union([z.literal("").transform(() => null), z.null(), z.email().max(320)]),
				notes,
				pitchSubject: optional(300),
				pitchBody: optional(10_000),
			}),
		}),
	)
	.handler(async ({ data: { brandId, targetId, fields } }) => {
		const session = await requireBrandSession(brandId);
		const { pageTitle, url } = await updateTarget(brandId, targetId, fields);
		await recordActivity(session, { brandId, kind: "outreach.updated", subject: pageTitle ?? url });
	});

export const setTargetStatusFn = createServerFn({ method: "POST" })
	.validator(targetInput.extend({ status: z.enum(OUTREACH_STATUSES) }))
	.handler(async ({ data: { brandId, targetId, status } }) => {
		const session = await requireBrandSession(brandId);
		const { pageTitle, url } = await setTargetStatus(brandId, targetId, status);
		await recordActivity(session, { brandId, kind: "outreach.updated", subject: pageTitle ?? url });
	});

export const draftPitchFn = createServerFn({ method: "POST" })
	.validator(targetInput.extend({ contactName: optional(200), notes }))
	.handler(async ({ data: { brandId, targetId, contactName, notes: context } }) => {
		const session = await requireBrandSession(brandId);
		return draftPitch(brandId, targetId, { sender: session.user.name, contactName, notes: context });
	});

export const deleteTargetFn = createServerFn({ method: "POST" })
	.validator(targetInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		await deleteTarget(data.brandId, data.targetId);
	});
