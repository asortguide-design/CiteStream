import { createServerFn } from "@tanstack/react-start";
import { db } from "@workspace/lib/db/db";
import { citations } from "@workspace/lib/db/schema";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";

export interface RunSource {
	url: string;
	domain: string;
	title: string | null;
}

/** What each answer cited, in the order it cited them. */
export const getRunSourcesFn = createServerFn({ method: "GET" })
	.validator(z.object({ brandId: z.string(), runIds: z.array(z.uuid()).max(50) }))
	.handler(async ({ data }): Promise<Record<string, RunSource[]>> => {
		await requireBrandSession(data.brandId);
		if (data.runIds.length === 0) return {};
		const rows = await db
			.select({
				runId: citations.promptRunId,
				url: citations.url,
				domain: citations.domain,
				title: citations.title,
			})
			.from(citations)
			.where(and(eq(citations.brandId, data.brandId), inArray(citations.promptRunId, data.runIds)))
			.orderBy(asc(citations.citationIndex));
		const byRun: Record<string, RunSource[]> = {};
		for (const { runId, ...source } of rows) {
			byRun[runId] ??= [];
			if (!byRun[runId].some((known) => known.url === source.url)) byRun[runId].push(source);
		}
		return byRun;
	});
