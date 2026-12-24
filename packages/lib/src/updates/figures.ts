/** The figures behind the update emails: how each of a person's brands did this week, and which rivals passed one. */
import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { brandSegment, brandSlugPrefix } from "../app-urls";
import { isRealMove, MIN_ANSWERS, share } from "../compare-shares";
import { db } from "../db/db";
import { brandActions, brands, member, organization } from "../db/schema";

const MIN_MOVE = 0.05;
/** Older news than this is left out, for someone who switches alerts back on after months. */
const ALERT_REACH_DAYS = 3;

export type Direction = "up" | "down" | "same";

export interface BrandWeek {
	brand: string;
	/** The brand's page in the app, without the site's address. */
	path: string;
	answers: number;
	rate: number;
	/** Null when the week before had too few answers to compare with. */
	before: { rate: number; direction: Direction } | null;
	/** The tracked rival named most often. */
	rival: { name: string; rate: number } | null;
	tasks: { open: number; next: string | null };
}

export interface RivalAlert {
	brand: string;
	path: string;
	title: string;
	detail: string;
}

type Counts = { answers: number; brand: number };

export function compareWeeks(before: Counts, after: Counts): BrandWeek["before"] {
	const [was, now] = [share(before.brand, before.answers), share(after.brand, after.answers)];
	if (Math.min(was.n, now.n) < MIN_ANSWERS) return null;
	const moved = isRealMove(was, now, MIN_ANSWERS, MIN_MOVE);
	return { rate: was.mean, direction: moved ? (now.mean > was.mean ? "up" : "down") : "same" };
}

async function brandsOf(userId: string) {
	const rows = await db
		.select({ id: brands.id, name: brands.name, slug: brands.slug, org: organization.slug })
		.from(brands)
		.innerJoin(member, eq(member.organizationId, brands.organizationId))
		.innerJoin(organization, eq(organization.id, brands.organizationId))
		.where(and(eq(member.userId, userId), eq(brands.enabled, true), eq(brands.onboarded, true)))
		.orderBy(asc(brands.name));
	return rows.map((row) => ({
		id: row.id,
		name: row.name,
		path: `${brandSlugPrefix({ slug: row.org })}${encodeURIComponent(brandSegment(row))}`,
	}));
}

async function weekOf(brand: { id: string; name: string; path: string }, now: Date): Promise<BrandWeek | null> {
	const end = now.toISOString();
	const [counts, rivals, tasks] = await Promise.all([
		db.execute<Counts & { later: boolean }>(sql`
			SELECT (r.bucket >= ${end}::timestamptz - interval '7 days') AS later,
				sum(r.runs)::int AS answers, sum(r.brand_mentioned_runs)::int AS brand
			FROM rollup_prompt_runs r JOIN prompts p ON p.id = r.prompt_id AND p.enabled
			WHERE r.brand_id = ${brand.id} AND r.bucket < ${end}::timestamptz
				AND r.bucket >= ${end}::timestamptz - interval '14 days'
			GROUP BY 1
		`),
		// Joined to the rivals tracked today, so one that was removed isn't reported on.
		db.execute<{ name: string; answers: number }>(sql`
			SELECT c.name, sum(r.runs)::int AS answers
			FROM rollup_competitor_mentions r
			JOIN prompts p ON p.id = r.prompt_id AND p.enabled
			JOIN (SELECT DISTINCT name FROM competitors WHERE brand_id = ${brand.id}) c ON c.name = r.competitor_name
			WHERE r.brand_id = ${brand.id} AND r.bucket < ${end}::timestamptz
				AND r.bucket >= ${end}::timestamptz - interval '7 days'
			GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 1
		`),
		db
			.select({ title: brandActions.title, open: sql<number>`count(*) OVER ()::int` })
			.from(brandActions)
			.where(and(eq(brandActions.brandId, brand.id), inArray(brandActions.status, ["todo", "doing"])))
			.orderBy(
				sql`CASE ${brandActions.priority} WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END`,
				desc(brandActions.createdAt),
			)
			.limit(1),
	]);
	const none: Counts = { answers: 0, brand: 0 };
	const after = counts.rows.find((row) => row.later) ?? none;
	if (after.answers === 0) return null;
	const [rival] = rivals.rows;
	return {
		brand: brand.name,
		path: brand.path,
		answers: after.answers,
		rate: after.brand / after.answers,
		before: compareWeeks(counts.rows.find((row) => !row.later) ?? none, after),
		rival: rival ? { name: rival.name, rate: Math.min(1, rival.answers / after.answers) } : null,
		tasks: { open: tasks[0]?.open ?? 0, next: tasks[0]?.title ?? null },
	};
}

/** One entry for each brand that was asked about this week. */
export async function weekForUser(userId: string, now: Date): Promise<BrandWeek[]> {
	const weeks: BrandWeek[] = [];
	// In turn rather than at once: someone with many brands shouldn't take every database connection.
	for (const brand of await brandsOf(userId)) {
		const week = await weekOf(brand, now);
		if (week) weeks.push(week);
	}
	return weeks;
}

/** The "a rival passed you" signals raised since the last alert and not dealt with yet. */
export async function rivalAlertsForUser(userId: string, since: Date, now: Date): Promise<RivalAlert[]> {
	const owned = new Map((await brandsOf(userId)).map((brand) => [brand.id, brand]));
	if (owned.size === 0) return [];
	const reach = new Date(now.getTime() - ALERT_REACH_DAYS * 86_400_000);
	const rows = await db
		.select({ brandId: brandActions.brandId, title: brandActions.title, detail: brandActions.detail })
		.from(brandActions)
		.where(
			and(
				inArray(brandActions.brandId, [...owned.keys()]),
				eq(brandActions.source, "signal"),
				// Signals raise only an overtaking as high; being named less is medium and waits for Monday.
				eq(brandActions.priority, "high"),
				eq(brandActions.status, "todo"),
				gt(brandActions.createdAt, since > reach ? since : reach),
			),
		)
		.orderBy(desc(brandActions.createdAt));
	return rows.flatMap(({ brandId, title, detail }) => {
		const brand = owned.get(brandId);
		return brand ? [{ brand: brand.name, path: brand.path, title, detail }] : [];
	});
}
