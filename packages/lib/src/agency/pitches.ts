import { randomBytes } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { type CheckView, openCheck } from "../brand-check/store";
import { db } from "../db/db";
import { brandChecks, organization, pitches } from "../db/schema";
import type { ReportLook } from "./look";
import { lookOfOrganization } from "./store";

/** An agency's own allowance a day, apart from the public page's. */
export const PITCHES_PER_DAY = 20;

export interface PitchView {
	note: string;
	check: CheckView;
	look: ReportLook;
}

const isPitchToken = (token: string): boolean => /^[A-Za-z0-9_-]{24}$/.test(token);

export async function addPitch(input: {
	organizationId: string;
	checkToken: string;
	note: string;
	createdBy: string;
}): Promise<string> {
	const [check] = await db
		.select({ id: brandChecks.id })
		.from(brandChecks)
		.where(eq(brandChecks.token, input.checkToken));
	if (!check) throw new Error("The check behind this pitch is gone");
	const token = randomBytes(18).toString("base64url");
	await db.insert(pitches).values({
		organizationId: input.organizationId,
		checkId: check.id,
		note: input.note,
		createdBy: input.createdBy,
		token,
	});
	return token;
}

export async function listPitches(organizationId: string) {
	const rows = await db
		.select({
			id: pitches.id,
			token: pitches.token,
			website: brandChecks.website,
			city: brandChecks.city,
			createdAt: pitches.createdAt,
		})
		.from(pitches)
		.innerJoin(brandChecks, eq(brandChecks.id, pitches.checkId))
		.where(eq(pitches.organizationId, organizationId))
		.orderBy(desc(pitches.createdAt))
		.limit(100);
	return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
}

/** The link stops working at once. */
export async function deletePitch(organizationId: string, id: string): Promise<void> {
	await db.delete(pitches).where(and(eq(pitches.id, id), eq(pitches.organizationId, organizationId)));
}

/** Null for a link that never existed or was deleted. Without a saved look, the organization's name stands in. */
export async function openPitch(token: string): Promise<PitchView | null> {
	if (!isPitchToken(token)) return null;
	const [row] = await db
		.select({
			note: pitches.note,
			organizationId: pitches.organizationId,
			organization: organization.name,
			checkToken: brandChecks.token,
		})
		.from(pitches)
		.innerJoin(brandChecks, eq(brandChecks.id, pitches.checkId))
		.innerJoin(organization, eq(organization.id, pitches.organizationId))
		.where(eq(pitches.token, token));
	if (!row) return null;
	const [check, look] = await Promise.all([openCheck(row.checkToken), lookOfOrganization(row.organizationId)]);
	if (!check) return null;
	return {
		note: row.note,
		check,
		look: look ?? { name: row.organization, logo: null, contact: null, hideCredit: false },
	};
}
