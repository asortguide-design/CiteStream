import { createHash } from "node:crypto";
import { dedupeKey } from "@workspace/lib/bulk-prompts";
import { db } from "@workspace/lib/db/db";
import { type BrandFact, brandFacts, brands, factFindings } from "@workspace/lib/db/schema";
import { and, asc, eq } from "drizzle-orm";
import { type FactDraft, MAX_FACTS } from "@/lib/facts";
import { m } from "@/paraglide/messages";

export async function listFacts(brandId: string): Promise<BrandFact[]> {
	return db
		.select()
		.from(brandFacts)
		.where(eq(brandFacts.brandId, brandId))
		.orderBy(asc(brandFacts.topic), asc(brandFacts.createdAt), asc(brandFacts.id));
}

/** Changes when what the facts say changes, so answers checked against older facts are checked again. */
export function factsStamp(facts: Pick<BrandFact, "id" | "topic" | "statement">[]): string {
	const lines = facts.map((fact) => JSON.stringify([fact.id, fact.topic, fact.statement])).sort();
	return createHash("sha256").update(lines.join("\n")).digest("hex").slice(0, 16);
}

export async function addFacts(brandId: string, drafts: FactDraft[]): Promise<BrandFact[]> {
	return db.transaction(async (tx) => {
		// Two imports at once would otherwise each see room for the same last places.
		await tx.select({ id: brands.id }).from(brands).where(eq(brands.id, brandId)).for("update");
		const existing = await tx
			.select({ topic: brandFacts.topic, statement: brandFacts.statement })
			.from(brandFacts)
			.where(eq(brandFacts.brandId, brandId));
		const keyOf = (fact: Pick<FactDraft, "topic" | "statement">) =>
			`${dedupeKey(fact.topic)}|${dedupeKey(fact.statement)}`;
		const seen = new Set(existing.map(keyOf));
		const fresh = drafts.filter((draft) => {
			const key = keyOf(draft);
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});
		if (existing.length + fresh.length > MAX_FACTS) throw new Error(m.fact_limit_reached({ max: MAX_FACTS }));
		if (fresh.length === 0) throw new Error(m.fact_already_listed());
		return tx
			.insert(brandFacts)
			.values(fresh.map((draft) => ({ ...draft, brandId })))
			.returning();
	});
}

export async function updateFact(brandId: string, factId: string, draft: FactDraft): Promise<BrandFact> {
	const own = and(eq(brandFacts.id, factId), eq(brandFacts.brandId, brandId));
	return db.transaction(async (tx) => {
		const [before] = await tx.select().from(brandFacts).where(own).for("update");
		if (!before) throw new Error(m.fact_not_found());
		const [after] = await tx.update(brandFacts).set(draft).where(own).returning();
		// Findings were judged against the old wording; the same answers are checked again against the new one.
		if (before.statement !== after.statement || before.topic !== after.topic) {
			await tx.delete(factFindings).where(and(eq(factFindings.factId, factId), eq(factFindings.brandId, brandId)));
		}
		return after;
	});
}

export async function deleteFact(brandId: string, factId: string): Promise<BrandFact> {
	const [deleted] = await db
		.delete(brandFacts)
		.where(and(eq(brandFacts.id, factId), eq(brandFacts.brandId, brandId)))
		.returning();
	if (!deleted) throw new Error(m.fact_not_found());
	return deleted;
}
