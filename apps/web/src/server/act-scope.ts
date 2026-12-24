import { db } from "@workspace/lib/db/db";
import { brands, member, prompts, user } from "@workspace/lib/db/schema";
import { and, asc, eq, inArray } from "drizzle-orm";

/** The ones that are this brand's, without repeats, in the order given. */
export async function ownedPromptIds(brandId: string, ids: string[]): Promise<string[]> {
	if (ids.length === 0) return [];
	const rows = await db
		.select({ id: prompts.id })
		.from(prompts)
		.where(and(eq(prompts.brandId, brandId), inArray(prompts.id, ids)));
	const owned = new Set(rows.map((row) => row.id));
	return [...new Set(ids)].filter((id) => owned.has(id));
}

export interface BrandMember {
	id: string;
	name: string;
}

export async function listBrandMembers(brandId: string): Promise<BrandMember[]> {
	return db
		.select({ id: user.id, name: user.name })
		.from(brands)
		.innerJoin(member, eq(member.organizationId, brands.organizationId))
		.innerJoin(user, eq(user.id, member.userId))
		.where(eq(brands.id, brandId))
		.orderBy(asc(user.name));
}
