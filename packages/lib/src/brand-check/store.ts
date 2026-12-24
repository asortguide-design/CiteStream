/** Keeps the free checks, and the limits that stop strangers from running up the AI bill. */
import { randomBytes } from "node:crypto";
import { and, count, desc, eq, gte, ne, sql } from "drizzle-orm";
import { db } from "../db/db";
import { brandChecks } from "../db/schema";
import { type CheckInput, checkKey } from "./input";
import { type CheckResult, checkResultSchema } from "./types";

const CHECKS_PER_VISITOR = 5;
const DEFAULT_DAILY_LIMIT = 50;
const REUSE_HOURS = 24;
/** Longer than the job may run, so only one whose worker died is still open after this. */
const STALLED_MINUTES = 12;

/**
 * How many new checks the whole site may run in 24 hours. BRAND_CHECK_DAILY_LIMIT sets it.
 * Without that, the hosted service allows 50 and any other copy of the app has the page off.
 */
export function dailyCheckLimit(env: Record<string, string | undefined> = process.env): number {
	const set = env.BRAND_CHECK_DAILY_LIMIT?.trim();
	if (set) return /^\d+$/.test(set) ? Number(set) : 0;
	return env.DEPLOYMENT_MODE === "cloud" ? DEFAULT_DAILY_LIMIT : 0;
}

export type StartedCheck =
	| { status: "started"; id: string; token: string }
	| { status: "existing"; token: string }
	| { status: "visitor_limit" }
	| { status: "site_limit" };

/** Marks checks a signed-in organization ran for its pitches, which strangers' limits don't touch. */
const ORGANIZATION = "org:";
export const organizationVisitor = (organizationId: string) => `${ORGANIZATION}${organizationId}`;

/**
 * `visitor` is an unreadable stand-in for the visitor's address, never the address itself, or an
 * organization from `organizationVisitor`, which has only its own limit.
 */
export async function startCheck(
	input: CheckInput,
	visitor: string,
	siteLimit: number,
	perVisitor = CHECKS_PER_VISITOR,
): Promise<StartedCheck> {
	const key = checkKey(input);
	const isOrganization = visitor.startsWith(ORGANIZATION);
	return db.transaction(async (tx) => {
		// One visitor at a time through here, or a burst of clicks could all pass the count together.
		await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('brand-check'))`);
		const dayAgo = gte(brandChecks.createdAt, sql`now() - ${`${REUSE_HOURS} hours`}::interval`);

		const [recent] = await tx
			.select({ token: brandChecks.token })
			.from(brandChecks)
			.where(and(eq(brandChecks.requestKey, key), ne(brandChecks.status, "failed"), dayAgo))
			.orderBy(desc(brandChecks.createdAt))
			.limit(1);
		if (recent) return { status: "existing", token: recent.token };

		const [{ mine, strangers }] = await tx
			.select({
				mine: count(sql`CASE WHEN ${brandChecks.visitor} = ${visitor} THEN 1 END`),
				strangers: count(sql`CASE WHEN ${brandChecks.visitor} NOT LIKE ${`${ORGANIZATION}%`} THEN 1 END`),
			})
			.from(brandChecks)
			.where(dayAgo);
		if (mine >= perVisitor) return { status: "visitor_limit" };
		if (!isOrganization && strangers >= siteLimit) return { status: "site_limit" };

		const token = randomBytes(9).toString("base64url");
		const [{ id }] = await tx
			.insert(brandChecks)
			.values({ token, requestKey: key, visitor, ...input })
			.returning({ id: brandChecks.id });
		return { status: "started", id, token };
	});
}

/** Marks the check as running and hands it over, or null if another worker already has it. */
export async function claimCheck(id: string): Promise<CheckInput | null> {
	const [claimed] = await db
		.update(brandChecks)
		.set({ status: "running" })
		.where(and(eq(brandChecks.id, id), eq(brandChecks.status, "waiting")))
		.returning({ website: brandChecks.website, city: brandChecks.city, rival: brandChecks.rival });
	return claimed ?? null;
}

export async function finishCheck(id: string, result: CheckResult): Promise<void> {
	await db.update(brandChecks).set({ status: "done", result, finishedAt: new Date() }).where(eq(brandChecks.id, id));
}

export async function failCheck(id: string): Promise<void> {
	await db.update(brandChecks).set({ status: "failed", finishedAt: new Date() }).where(eq(brandChecks.id, id));
}

export type CheckView =
	| { status: "pending"; website: string; city: string | null; rival: string | null }
	| { status: "failed"; website: string; city: string | null; rival: string | null }
	| { status: "done"; result: CheckResult; checkedAt: string };

export function isCheckToken(token: string): boolean {
	return /^[A-Za-z0-9_-]{12}$/.test(token);
}

export async function openCheck(token: string): Promise<CheckView | null> {
	if (!isCheckToken(token)) return null;
	const [row] = await db
		.select({
			status: brandChecks.status,
			website: brandChecks.website,
			city: brandChecks.city,
			rival: brandChecks.rival,
			result: brandChecks.result,
			finishedAt: brandChecks.finishedAt,
			stalled: sql<boolean>`${brandChecks.createdAt} < now() - ${`${STALLED_MINUTES} minutes`}::interval`,
		})
		.from(brandChecks)
		.where(eq(brandChecks.token, token))
		.limit(1);
	if (!row) return null;
	const { status, website, city, rival, stalled } = row;
	if (status === "done") {
		const result = checkResultSchema.safeParse(row.result);
		if (result.success && row.finishedAt) {
			return { status: "done", result: result.data, checkedAt: row.finishedAt.toISOString() };
		}
	}
	const pending = (status === "waiting" || status === "running") && !stalled;
	return { status: pending ? "pending" : "failed", website, city, rival };
}
