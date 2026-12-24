import { createServerFn } from "@tanstack/react-start";
import { db } from "@workspace/lib/db/db";
import { activityLog } from "@workspace/lib/db/schema";
import { and, desc, eq, ilike, inArray, or, type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { containing } from "@/lib/citation-read";
import { ACTIVITY_KINDS } from "@/server/activity";

const PAGE_SIZE = 50;
const MAX_EXPORT = 10_000;

const filterSchema = z.object({
	brandId: z.string(),
	/** An account id, or the name for entries whose account is gone. */
	person: z.string().max(320).optional(),
	/** The part of the kind before the dot. */
	area: z.string().max(40).optional(),
	search: z.string().max(200).optional(),
});

function matching(filter: z.infer<typeof filterSchema>): SQL | undefined {
	const search = filter.search?.trim();
	const kinds = filter.area ? ACTIVITY_KINDS.filter((kind) => kind.startsWith(`${filter.area}.`)) : null;
	return and(
		eq(activityLog.brandId, filter.brandId),
		filter.person ? eq(sql`coalesce(${activityLog.userId}, ${activityLog.actorName})`, filter.person) : undefined,
		kinds ? (kinds.length > 0 ? inArray(activityLog.kind, kinds) : sql`FALSE`) : undefined,
		search
			? or(ilike(activityLog.subject, containing(search)), ilike(activityLog.actorName, containing(search)))
			: undefined,
	);
}

const columns = {
	id: activityLog.id,
	actorName: activityLog.actorName,
	kind: activityLog.kind,
	subject: activityLog.subject,
	createdAt: activityLog.createdAt,
};

export const getActivityFn = createServerFn({ method: "GET" })
	.validator(filterSchema.extend({ page: z.number().int().min(0).max(10_000).default(0) }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		const where = matching(data);
		const [entries, [{ total }], people] = await Promise.all([
			db
				.select(columns)
				.from(activityLog)
				.where(where)
				.orderBy(desc(activityLog.createdAt), desc(activityLog.id))
				.limit(PAGE_SIZE)
				.offset(data.page * PAGE_SIZE),
			db.select({ total: sql<number>`count(*)::int` }).from(activityLog).where(where),
			db
				.select({
					id: sql<string>`coalesce(${activityLog.userId}, ${activityLog.actorName})`.as("person"),
					name: sql<string>`(array_agg(${activityLog.actorName} ORDER BY ${activityLog.createdAt} DESC))[1]`,
				})
				.from(activityLog)
				.where(eq(activityLog.brandId, data.brandId))
				.groupBy(sql`person`)
				.orderBy(sql`2`)
				.limit(200),
		]);
		return {
			entries: entries.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() })),
			total,
			pageSize: PAGE_SIZE,
			people,
		};
	});

export const exportActivityFn = createServerFn({ method: "GET" })
	.validator(filterSchema)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		const entries = await db
			.select(columns)
			.from(activityLog)
			.where(matching(data))
			.orderBy(desc(activityLog.createdAt), desc(activityLog.id))
			.limit(MAX_EXPORT);
		return entries.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() }));
	});
