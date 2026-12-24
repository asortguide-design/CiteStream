import { and, asc, eq, isNotNull, lt, sql } from "drizzle-orm";
import { slugify } from "../app-urls";
import { db } from "../db/db";
import { cityBoards } from "../db/schema";
import { type BoardResult, boardResultSchema } from "./types";

const REFRESH_DAYS = 30;
/** Longer than a run takes, so only a worker that stopped halfway leaves one this old. */
const STALLED_MINUTES = 30;

export type BoardStatus = "waiting" | "running" | "ready" | "failed";
type BoardRow = typeof cityBoards.$inferSelect;

export interface PublicBoard {
	slug: string;
	city: string;
	category: string;
	questions: string[];
	result: BoardResult;
	ranAt: string;
}

const resultOf = (row: BoardRow) => boardResultSchema.safeParse(row.result).data ?? null;

/** False when there is one for this city and category already. */
export async function addBoard(city: string, category: string): Promise<boolean> {
	const slug = slugify(`${category} in ${city}`, "");
	if (!slug) return false;
	const added = await db
		.insert(cityBoards)
		.values({ slug, city, category })
		.onConflictDoNothing({ target: cityBoards.slug })
		.returning({ id: cityBoards.id });
	return added.length > 0;
}

export async function listBoards() {
	const rows = await db.select().from(cityBoards).orderBy(asc(cityBoards.city), asc(cityBoards.category));
	return rows.map((row) => ({
		id: row.id,
		slug: row.slug,
		city: row.city,
		category: row.category,
		status: row.status as BoardStatus,
		published: row.published,
		hidden: row.hidden,
		result: resultOf(row),
		ranAt: row.ranAt?.toISOString() ?? null,
	}));
}

export async function publishBoard(id: string, published: boolean): Promise<void> {
	await db
		.update(cityBoards)
		.set({ published })
		.where(and(eq(cityBoards.id, id), isNotNull(cityBoards.result)));
}

export async function hideBusiness(id: string, name: string, hide: boolean): Promise<void> {
	const without = sql`array_remove(${cityBoards.hidden}, ${name})`;
	await db
		.update(cityBoards)
		.set({ hidden: hide ? sql`array_append(${without}, ${name})` : without })
		.where(eq(cityBoards.id, id));
}

export async function runBoardAgain(id: string): Promise<void> {
	await db
		.update(cityBoards)
		.set({ status: "waiting" })
		.where(and(eq(cityBoards.id, id), sql`${cityBoards.status} IN ('ready', 'failed')`));
}

export async function deleteBoard(id: string): Promise<void> {
	await db.delete(cityBoards).where(eq(cityBoards.id, id));
}

function toPublic(row: BoardRow): PublicBoard | null {
	const result = resultOf(row);
	if (!result || !row.ranAt) return null;
	const hidden = new Set(row.hidden);
	const businesses = result.businesses.filter(({ name }) => !hidden.has(name));
	const { slug, city, category, questions } = row;
	return { slug, city, category, questions, result: { ...result, businesses }, ranAt: row.ranAt.toISOString() };
}

/** `preview` lets an admin see a board before it is published. */
export async function openBoard(slug: string, preview = false): Promise<PublicBoard | null> {
	const [row] = await db
		.select()
		.from(cityBoards)
		.where(and(eq(cityBoards.slug, slug), preview ? undefined : eq(cityBoards.published, true)));
	return row ? toPublic(row) : null;
}

export async function publishedBoards(): Promise<PublicBoard[]> {
	const rows = await db
		.select()
		.from(cityBoards)
		.where(eq(cityBoards.published, true))
		.orderBy(asc(cityBoards.city), asc(cityBoards.category));
	return rows.flatMap((row) => toPublic(row) ?? []);
}

/** Published boards run again every month; one whose worker died is marked failed rather than paid for twice. */
export async function scheduleBoards(): Promise<void> {
	await db
		.update(cityBoards)
		.set({ status: "failed" })
		.where(
			and(
				eq(cityBoards.status, "running"),
				lt(cityBoards.startedAt, sql`now() - ${`${STALLED_MINUTES} minutes`}::interval`),
			),
		);
	await db
		.update(cityBoards)
		.set({ status: "waiting" })
		.where(
			and(
				eq(cityBoards.status, "ready"),
				eq(cityBoards.published, true),
				lt(cityBoards.ranAt, sql`now() - ${`${REFRESH_DAYS} days`}::interval`),
			),
		);
}

export async function claimBoard(): Promise<BoardRow | null> {
	const [claimed] = await db
		.update(cityBoards)
		.set({ status: "running", startedAt: new Date() })
		.where(
			eq(
				cityBoards.id,
				sql`(
					SELECT id FROM city_boards WHERE status = 'waiting' ORDER BY updated_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
				)`,
			),
		)
		.returning();
	return claimed ?? null;
}

export async function finishBoard(id: string, questions: string[], result: BoardResult): Promise<void> {
	await db
		.update(cityBoards)
		.set({ status: "ready", questions, result, ranAt: new Date() })
		.where(eq(cityBoards.id, id));
}

/** The figures from the last good run stay on the page. */
export async function failBoard(id: string): Promise<void> {
	await db.update(cityBoards).set({ status: "failed" }).where(eq(cityBoards.id, id));
}
