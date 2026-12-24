import { createServerFn } from "@tanstack/react-start";
import { CONTENT_FORMATS, MAX_PAGES_PER_DAY, MAX_QUEUED_PAGES } from "@workspace/lib/content/formats";
import { saveAutopilotSettings } from "@workspace/lib/content/plan";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { WORDPRESS_TYPES } from "@/lib/wordpress";
import { recordActivity } from "@/server/activity";
import { getAutopilot, queuePages, removePage, retryPage } from "@/server/autopilot-core";
import { connectWordpress, disconnectWordpress, getWordpress } from "@/server/wordpress";

const brandInput = z.object({ brandId: z.string() });
const pageInput = brandInput.extend({ pageId: z.uuid() });

export const getAutopilotFn = createServerFn({ method: "GET" })
	.validator(brandInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getAutopilot(data.brandId);
	});

export const saveAutopilotFn = createServerFn({ method: "POST" })
	.validator(
		brandInput.extend({
			change: z.object({
				planOn: z.boolean().optional(),
				pagesPerDay: z.number().int().min(1).max(MAX_PAGES_PER_DAY).optional(),
				signalsOn: z.boolean().optional(),
				signalDrafts: z.boolean().optional(),
			}),
		}),
	)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		await saveAutopilotSettings(data.brandId, data.change);
	});

export const queuePagesFn = createServerFn({ method: "POST" })
	.validator(
		brandInput.extend({
			promptIds: z.array(z.uuid()).min(1).max(MAX_QUEUED_PAGES),
			/** Null picks the one that suits each question. */
			format: z.enum(CONTENT_FORMATS).nullable(),
			note: z.string().trim().max(2000),
		}),
	)
	.handler(async ({ data: { brandId, ...input } }) => {
		const session = await requireBrandSession(brandId);
		const { added } = await queuePages(brandId, input);
		if (added > 0) await recordActivity(session, { brandId, kind: "content.planned", subject: String(added) });
		return { added };
	});

export const removePageFn = createServerFn({ method: "POST" })
	.validator(pageInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		await removePage(data.brandId, data.pageId);
	});

export const retryPageFn = createServerFn({ method: "POST" })
	.validator(pageInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		await retryPage(data.brandId, data.pageId);
	});

export const getWordpressFn = createServerFn({ method: "GET" })
	.validator(brandInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getWordpress(data.brandId);
	});

export const connectWordpressFn = createServerFn({ method: "POST" })
	.validator(
		brandInput.extend({
			url: z.string().trim().min(1).max(2000),
			username: z.string().trim().min(1).max(200),
			password: z.string().trim().min(1).max(200),
			postType: z.enum(WORDPRESS_TYPES),
		}),
	)
	.handler(async ({ data: { brandId, ...input } }) => {
		const session = await requireBrandSession(brandId);
		const { siteUrl } = await connectWordpress(brandId, input);
		await recordActivity(session, { brandId, kind: "content.connected", subject: siteUrl });
	});

export const disconnectWordpressFn = createServerFn({ method: "POST" })
	.validator(brandInput)
	.handler(async ({ data: { brandId } }) => {
		const session = await requireBrandSession(brandId);
		await disconnectWordpress(brandId);
		await recordActivity(session, { brandId, kind: "content.disconnected", subject: "WordPress" });
	});
