import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { lookbackSchema } from "@/lib/lookback";
import { promptScopeFields, promptScopeOf } from "@/lib/prompt-scope";
import { type DashboardSummaryResponse, getDashboardSummary } from "@/server/dashboard-core";

export type { DashboardSummaryResponse, OverviewCard } from "@/server/dashboard-core";

export const getDashboardSummaryFn = createServerFn({ method: "GET" })
	.validator(
		z.object({
			brandId: z.string(),
			lookback: lookbackSchema.default("1m"),
			model: z.string().optional(),
			...promptScopeFields,
			timezone: z.string().default("UTC"),
		}),
	)
	.handler(async ({ data }): Promise<DashboardSummaryResponse> => {
		await requireBrandSession(data.brandId);

		return getDashboardSummary(data.brandId, {
			lookback: data.lookback,
			timezone: data.timezone,
			filters: { model: data.model, ...promptScopeOf(data) },
		});
	});
