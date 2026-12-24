import { eq } from "drizzle-orm";
import { db } from "../db/db";
import { brands, reportLooks } from "../db/schema";
import type { ReportLook } from "./look";

const columns = {
	name: reportLooks.name,
	logo: reportLooks.logo,
	contact: reportLooks.contact,
	hideCredit: reportLooks.hideCredit,
};

export async function lookOfOrganization(organizationId: string): Promise<ReportLook | null> {
	const [look] = await db.select(columns).from(reportLooks).where(eq(reportLooks.organizationId, organizationId));
	return look ?? null;
}

export async function lookOfBrand(brandId: string): Promise<ReportLook | null> {
	const [look] = await db
		.select(columns)
		.from(reportLooks)
		.innerJoin(brands, eq(brands.organizationId, reportLooks.organizationId))
		.where(eq(brands.id, brandId));
	return look ?? null;
}

export async function saveLook(organizationId: string, look: ReportLook): Promise<void> {
	await db
		.insert(reportLooks)
		.values({ organizationId, ...look })
		.onConflictDoUpdate({ target: reportLooks.organizationId, set: { ...look, updatedAt: new Date() } });
}

/** Back to the app's own name and logo. */
export async function removeLook(organizationId: string): Promise<void> {
	await db.delete(reportLooks).where(eq(reportLooks.organizationId, organizationId));
}
