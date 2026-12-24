import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { DEFAULT_LOOKBACK, lookbackSchema } from "@/lib/lookback";
import { promptScopeFields, promptScopeOf } from "@/lib/prompt-scope";
import { getAiOverviewSources, getAiOverviewSummary, getAiVisits } from "@/server/ai-overviews-core";

const brandInput = z.object({ brandId: z.string() });
const periodInput = brandInput.extend({ lookback: lookbackSchema.default(DEFAULT_LOOKBACK) });

export const getAiOverviewSourcesFn = createServerFn({ method: "GET" })
	.validator(brandInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getAiOverviewSources(data.brandId);
	});

export const getAiVisitsFn = createServerFn({ method: "GET" })
	.validator(periodInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getAiVisits(data.brandId, data.lookback);
	});

export const getAiOverviewSummaryFn = createServerFn({ method: "GET" })
	.validator(periodInput.extend({ ...promptScopeFields, timezone: z.string().default("UTC") }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getAiOverviewSummary(data.brandId, {
			lookback: data.lookback,
			timezone: data.timezone,
			scope: promptScopeOf(data),
		});
	});
