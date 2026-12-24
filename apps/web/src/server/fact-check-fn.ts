import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { FINDING_STATUSES } from "@/lib/fact-check";
import { recordActivity } from "@/server/activity";
import { checkAnswers, getFactCheckState, reviewFindings } from "@/server/fact-check";

const input = z.object({ brandId: z.string() });

export const getFactCheckFn = createServerFn({ method: "GET" })
	.validator(input)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getFactCheckState(data.brandId);
	});

export const checkAnswersFn = createServerFn({ method: "POST" })
	.validator(input)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return checkAnswers(data.brandId);
	});

export const reviewFindingsFn = createServerFn({ method: "POST" })
	.validator(input.extend({ findingIds: z.array(z.uuid()).min(1).max(300), status: z.enum(FINDING_STATUSES) }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const topic = await reviewFindings(data.brandId, data.findingIds, data.status);
		await recordActivity(session, { brandId: data.brandId, kind: "finding.reviewed", subject: topic });
		return { status: data.status };
	});
