import { createServerFn } from "@tanstack/react-start";
import { db } from "@workspace/lib/db/db";
import { brandActions, brandOpportunities } from "@workspace/lib/db/schema";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";

const SHOWN = 3;

export interface NextSteps {
	/** Where the items come from: the board, or the last stored opportunities while the board is empty. */
	source: "board" | "opportunities";
	/** Everything open, of which `items` is the top. */
	total: number;
	items: { id: string; title: string; category: string; priority: string | null; doing: boolean }[];
}

/** The report is model output, so only what is read is checked, and one that has drifted reads as none. */
const storedReport = z.object({ opportunities: z.array(z.object({ title: z.string(), category: z.string() })) });

export const getNextStepsFn = createServerFn({ method: "GET" })
	.validator(z.object({ brandId: z.string() }))
	.handler(async ({ data }): Promise<NextSteps> => {
		await requireBrandSession(data.brandId);

		const open = and(eq(brandActions.brandId, data.brandId), inArray(brandActions.status, ["todo", "doing"]));
		const [actions, total] = await Promise.all([
			db
				.select({
					id: brandActions.id,
					title: brandActions.title,
					category: brandActions.category,
					priority: brandActions.priority,
					status: brandActions.status,
				})
				.from(brandActions)
				.where(open)
				.orderBy(
					sql`array_position(array['high', 'medium', 'low'], ${brandActions.priority})`,
					sql`${brandActions.dueOn} asc nulls last`,
					brandActions.createdAt,
				)
				.limit(SHOWN),
			db.$count(brandActions, open),
		]);
		if (actions.length > 0) {
			return {
				source: "board",
				total,
				items: actions.map(({ status, ...action }) => ({ ...action, doing: status === "doing" })),
			};
		}

		// Only what is already stored: generating a report costs a model call, which opening the overview mustn't.
		const [latest] = await db
			.select({ report: brandOpportunities.report })
			.from(brandOpportunities)
			.where(eq(brandOpportunities.brandId, data.brandId))
			.orderBy(desc(brandOpportunities.createdAt))
			.limit(1);
		const found = storedReport.safeParse(latest?.report).data?.opportunities ?? [];
		return {
			source: "opportunities",
			total: found.length,
			items: found
				.slice(0, SHOWN)
				.map(({ title, category }) => ({ id: title, title, category, priority: null, doing: false })),
		};
	});
