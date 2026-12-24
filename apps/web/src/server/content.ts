import { createServerFn } from "@tanstack/react-start";
import { CONTENT_FORMATS, MAX_DRAFT_QUESTIONS } from "@workspace/lib/content/formats";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { moveAction } from "@/server/actions-core";
import { recordActivity } from "@/server/activity";
import {
	countFacts,
	createBlankDraft,
	type Draft,
	deleteDraft,
	generateDraft,
	getDraft,
	listDrafts,
	saveDraft,
	setDraftFormat,
	setDraftStatus,
} from "@/server/content-core";
import { checkWordpress, type SentDraft, sendToWordpress } from "@/server/wordpress";

const brandInput = z.object({ brandId: z.string() });
const draftInput = brandInput.extend({ draftId: z.uuid() });
const newDraftInput = brandInput.extend({
	mode: z.enum(["blank", "generate"]),
	title: z.string().trim().max(200),
	format: z.enum(CONTENT_FORMATS),
	promptIds: z.array(z.uuid()).max(MAX_DRAFT_QUESTIONS),
	note: z.string().trim().max(2000),
	actionId: z.uuid().optional(),
	finding: z.string().max(1000).optional(),
});

export const listDraftsFn = createServerFn({ method: "GET" })
	.validator(brandInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return listDrafts(data.brandId);
	});

export const getDraftFn = createServerFn({ method: "GET" })
	.validator(draftInput)
	.handler(async ({ data }): Promise<Draft | null> => {
		await requireBrandSession(data.brandId);
		return getDraft(data.brandId, data.draftId);
	});

export const countFactsFn = createServerFn({ method: "GET" })
	.validator(brandInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return countFacts(data.brandId);
	});

export const createDraftFn = createServerFn({ method: "POST" })
	.validator(newDraftInput)
	.handler(async ({ data: { brandId, mode, ...input } }) => {
		const session = await requireBrandSession(brandId);
		const created = await (mode === "generate" ? generateDraft : createBlankDraft)(brandId, input);
		await recordActivity(session, { brandId, kind: "content.created", subject: created.title });
		return { id: created.id };
	});

export const saveDraftFn = createServerFn({ method: "POST" })
	.validator(
		draftInput.extend({
			title: z.string().trim().min(1).max(200),
			body: z.string().max(200_000),
			version: z.string().nullable(),
		}),
	)
	.handler(async ({ data: { brandId, draftId, title, body, version } }) => {
		await requireBrandSession(brandId);
		return saveDraft(brandId, draftId, { title, body }, version);
	});

export const setDraftStatusFn = createServerFn({ method: "POST" })
	.validator(draftInput.extend({ status: z.enum(["draft", "review"]) }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		await setDraftStatus(data.brandId, data.draftId, data.status);
	});

export const setDraftFormatFn = createServerFn({ method: "POST" })
	.validator(draftInput.extend({ format: z.enum(CONTENT_FORMATS) }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		await setDraftFormat(data.brandId, data.draftId, data.format);
	});

export const publishDraftFn = createServerFn({ method: "POST" })
	.validator(draftInput.extend({ url: z.url({ protocol: /^https?$/ }).max(2000), finishAction: z.boolean() }))
	.handler(async ({ data: { brandId, draftId, url, finishAction } }) => {
		const session = await requireBrandSession(brandId);
		const { title, actionId } = await setDraftStatus(brandId, draftId, "published", url);
		await recordActivity(session, { brandId, kind: "content.published", subject: title });
		if (!finishAction || !actionId) return;
		const moved = await moveAction(brandId, actionId, "done");
		if (moved.changed) await recordActivity(session, { brandId, kind: "action.completed", subject: moved.title });
	});

type Session = Awaited<ReturnType<typeof requireBrandSession>>;

/** A copy that turns out to be live in WordPress is marked published here too. */
async function adoptLive(session: Session, brandId: string, draftId: string, { title, liveUrl }: SentDraft) {
	if (liveUrl) {
		await setDraftStatus(brandId, draftId, "published", liveUrl);
		await recordActivity(session, { brandId, kind: "content.published", subject: title });
	}
	return { live: liveUrl !== null };
}

export const sendToWordpressFn = createServerFn({ method: "POST" })
	.validator(draftInput)
	.handler(async ({ data: { brandId, draftId } }) => {
		const session = await requireBrandSession(brandId);
		const sent = await sendToWordpress(brandId, draftId);
		await recordActivity(session, { brandId, kind: "content.sent", subject: sent.title });
		return adoptLive(session, brandId, draftId, sent);
	});

export const checkWordpressFn = createServerFn({ method: "POST" })
	.validator(draftInput)
	.handler(async ({ data: { brandId, draftId } }) => {
		const session = await requireBrandSession(brandId);
		return adoptLive(session, brandId, draftId, await checkWordpress(brandId, draftId));
	});

export const deleteDraftFn = createServerFn({ method: "POST" })
	.validator(draftInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		await deleteDraft(data.brandId, data.draftId);
	});
