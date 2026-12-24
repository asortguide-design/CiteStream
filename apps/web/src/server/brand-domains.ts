import { extractDomain } from "@workspace/lib/citations/domain-categories";
import { db } from "@workspace/lib/db/db";
import { brands, competitors } from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import type { OwnedDomains } from "@/lib/citation-read";

export async function ownedDomains(brandId: string): Promise<OwnedDomains> {
	const [[brand], rivals] = await Promise.all([
		db
			.select({ website: brands.website, additionalDomains: brands.additionalDomains })
			.from(brands)
			.where(eq(brands.id, brandId))
			.limit(1),
		db.select({ domains: competitors.domains }).from(competitors).where(eq(competitors.brandId, brandId)),
	]);
	const clean = (domains: string[]) => [...new Set(domains.map(extractDomain).filter(Boolean))];
	return {
		brandDomains: clean([brand?.website ?? "", ...(brand?.additionalDomains ?? [])]),
		competitorDomains: clean(rivals.flatMap((rival) => rival.domains)),
	};
}
