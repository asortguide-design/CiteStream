/**
 * Who gets which update email, and when each was last sent. Everyone starts with both on, but nothing
 * is sent until the site has an email provider set up.
 */
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "../db/db";
import { emailPreferences, user } from "../db/schema";

export interface EmailChoices {
	weekly: boolean;
	rivalAlerts: boolean;
}

export interface Recipient {
	userId: string;
	email: string;
	token: string;
	/** What happened after this moment is news to them. */
	since: Date;
}

/** At most one alert a day, with some slack so an hourly check does not drift later every day. */
const ALERT_GAP_MS = 20 * 3_600_000;
/** Monday, 04:00 UTC: Monday morning in India, Sunday evening in America. */
const WEEKLY_HOUR_UTC = 4;

export const isUpdatesToken = (token: string): boolean => /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(token);

export function lastWeeklyTime(now: Date): Date {
	const time = new Date(now);
	time.setUTCHours(WEEKLY_HOUR_UTC, 0, 0, 0);
	time.setUTCDate(time.getUTCDate() - ((time.getUTCDay() + 6) % 7));
	// Early on a Monday, this week's hasn't come yet.
	if (time > now) time.setUTCDate(time.getUTCDate() - 7);
	return time;
}

/** Gives everyone a row, so each has a link of their own before the first email goes out. */
export async function addMissingPreferences(): Promise<void> {
	await db.execute(sql`
		INSERT INTO ${emailPreferences} (user_id) SELECT id FROM ${user} ON CONFLICT (user_id) DO NOTHING
	`);
}

export async function preferencesToken(userId: string): Promise<string> {
	await db.insert(emailPreferences).values({ userId }).onConflictDoNothing({ target: emailPreferences.userId });
	const [row] = await db
		.select({ token: emailPreferences.token })
		.from(emailPreferences)
		.where(eq(emailPreferences.userId, userId));
	return row.token;
}

export async function openPreferences(token: string): Promise<(EmailChoices & { email: string }) | null> {
	if (!isUpdatesToken(token)) return null;
	const [row] = await db
		.select({ email: user.email, weekly: emailPreferences.weekly, rivalAlerts: emailPreferences.rivalAlerts })
		.from(emailPreferences)
		.innerJoin(user, eq(user.id, emailPreferences.userId))
		.where(eq(emailPreferences.token, token));
	return row ?? null;
}

export async function savePreferences(token: string, choices: EmailChoices): Promise<boolean> {
	if (!isUpdatesToken(token)) return false;
	const saved = await db
		.update(emailPreferences)
		.set({ weekly: choices.weekly, rivalAlerts: choices.rivalAlerts })
		.where(eq(emailPreferences.token, token))
		.returning({ userId: emailPreferences.userId });
	return saved.length > 0;
}

export type UpdateKind = "weekly" | "alert";

/** Someone new waits for the next Monday, rather than getting a "weekly" email on a Thursday. */
function isDue(kind: UpdateKind, now: Date) {
	if (kind === "weekly") {
		return and(
			eq(emailPreferences.weekly, true),
			lt(sql`coalesce(${emailPreferences.weeklySentAt}, ${emailPreferences.createdAt})`, lastWeeklyTime(now)),
		);
	}
	return and(
		eq(emailPreferences.rivalAlerts, true),
		or(isNull(emailPreferences.alertedAt), lt(emailPreferences.alertedAt, new Date(now.getTime() - ALERT_GAP_MS))),
	);
}

export async function dueRecipients(kind: UpdateKind, now: Date, verifiedOnly: boolean): Promise<Recipient[]> {
	const sentAt = kind === "weekly" ? emailPreferences.weeklySentAt : emailPreferences.alertedAt;
	const rows = await db
		.select({
			userId: emailPreferences.userId,
			email: user.email,
			token: emailPreferences.token,
			sentAt,
			createdAt: emailPreferences.createdAt,
		})
		.from(emailPreferences)
		.innerJoin(user, eq(user.id, emailPreferences.userId))
		.where(and(isDue(kind, now), verifiedOnly ? eq(user.emailVerified, true) : undefined));
	return rows.map(({ sentAt: last, createdAt, ...row }) => ({ ...row, since: last ?? createdAt }));
}

/**
 * Marks the email as sent before it is, so two workers can't both send it. False when someone else
 * got there first, or the person switched it off a moment ago.
 */
export async function claimSend(kind: UpdateKind, userId: string, now: Date): Promise<boolean> {
	const claimed = await db
		.update(emailPreferences)
		.set(kind === "weekly" ? { weeklySentAt: now } : { alertedAt: now })
		.where(and(eq(emailPreferences.userId, userId), isDue(kind, now)))
		.returning({ userId: emailPreferences.userId });
	return claimed.length > 0;
}

/** Puts the clock back after a failed send, so the next hour tries again. */
export async function releaseSend(kind: UpdateKind, userId: string, since: Date): Promise<void> {
	await db
		.update(emailPreferences)
		.set(kind === "weekly" ? { weeklySentAt: since } : { alertedAt: since })
		.where(eq(emailPreferences.userId, userId));
}
