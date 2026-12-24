import { extractDomain } from "@workspace/lib/citations/domain-categories";
import { db } from "@workspace/lib/db/db";
import { brands, siteAudits } from "@workspace/lib/db/schema";
import { type AuditResult, auditSite, compareAudits, ownSite, SiteUnreachableError } from "@workspace/lib/site-audit";
import type { AuditChanges } from "@workspace/lib/site-audit/types";
import { desc, eq } from "drizzle-orm";
import { getCitationUrlStats } from "@/lib/rollup-read";
import { resolveLookbackRange } from "@/lib/timezone-utils";
import { m } from "@/paraglide/messages";

const HISTORY = 12;
const MIN_GAP_MS = 20_000;

export interface SiteAuditEntry {
	id: string;
	url: string;
	score: number;
	/** ISO instant. */
	checkedAt: string;
	result: AuditResult;
	/** Against the audit before it; null for the first. */
	changes: AuditChanges | null;
	previousScore: number | null;
}

const isCurrent = (result: unknown): result is AuditResult =>
	typeof result === "object" && result !== null && (result as { version?: unknown }).version === 1;

export async function listSiteAudits(brandId: string): Promise<SiteAuditEntry[]> {
	const rows = await db
		.select()
		.from(siteAudits)
		.where(eq(siteAudits.brandId, brandId))
		.orderBy(desc(siteAudits.createdAt))
		.limit(HISTORY + 1);
	const audits = rows.flatMap(({ result, ...row }) => (isCurrent(result) ? [{ ...row, result }] : []));
	return audits.slice(0, HISTORY).map((audit, index) => {
		const before = audits[index + 1];
		return {
			id: audit.id,
			url: audit.url,
			score: audit.score,
			checkedAt: audit.createdAt.toISOString(),
			result: audit.result,
			changes: before ? compareAudits(before.result, audit.result) : null,
			previousScore: before?.score ?? null,
		};
	});
}

async function citedOwnPages(brandId: string, domains: string[]): Promise<string[]> {
	const { fromDateStr, toDateStr } = resolveLookbackRange("3m", "UTC");
	const isOwn = ownSite(domains);
	const stats = await getCitationUrlStats({ brandId, from: fromDateStr, to: toDateStr, timezone: "UTC" });
	return stats
		.filter((page) => isOwn(page.url))
		.sort((a, b) => b.count - a.count)
		.map((page) => page.url);
}

function unreachableMessage(error: SiteUnreachableError): string {
	const site = extractDomain(error.url);
	if (error.redirectsTo) return m.site_redirects_elsewhere({ site, target: extractDomain(error.redirectsTo) });
	return m.site_did_not_answer({ site });
}

/** Audits the brand's own website only: the address comes from the brand, never from the request. */
export async function auditBrandSite(brandId: string): Promise<{ id: string; url: string }> {
	const [brand] = await db
		.select({ website: brands.website, additionalDomains: brands.additionalDomains })
		.from(brands)
		.where(eq(brands.id, brandId));
	if (!brand) throw new Error(m.brand_not_found());

	const [latest] = await db
		.select({ createdAt: siteAudits.createdAt })
		.from(siteAudits)
		.where(eq(siteAudits.brandId, brandId))
		.orderBy(desc(siteAudits.createdAt))
		.limit(1);
	if (latest && Date.now() - latest.createdAt.getTime() < MIN_GAP_MS) throw new Error(m.site_was_just_checked());

	const domains = [extractDomain(brand.website), ...brand.additionalDomains.map(extractDomain)];
	const citedUrls = await citedOwnPages(brandId, domains);
	try {
		const { score, ...result } = await auditSite({ ...brand, citedUrls });
		const [saved] = await db
			.insert(siteAudits)
			.values({ brandId, url: result.origin, score, result })
			.returning({ id: siteAudits.id, url: siteAudits.url });
		return saved;
	} catch (error) {
		if (error instanceof SiteUnreachableError) throw new Error(unreachableMessage(error));
		throw error;
	}
}
