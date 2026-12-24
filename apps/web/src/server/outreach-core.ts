import {
	type CitationCategory,
	extractDomain,
	isGoogleSurfaceUrl,
	normalizeUrl,
} from "@workspace/lib/citations/domain-categories";
import { classifyUrl } from "@workspace/lib/citations/domain-lists";
import { db } from "@workspace/lib/db/db";
import { brandFacts, brands, competitors, type OutreachTarget, outreachTargets } from "@workspace/lib/db/schema";
import { runStructuredCompletionPrompt } from "@workspace/lib/onboarding";
import { and, desc, eq } from "drizzle-orm";
import { type Lift, measureLift, rateOf } from "@/lib/lift";
import type { OutreachStatus } from "@/lib/outreach-board";
import { breaksPitchRules, type Pitch, pitchPrompt, pitchSchema } from "@/lib/outreach-prompt";
import { type CitedPageGap, getPagesMissingBrand, getTargetStandings } from "@/lib/outreach-read";
import { m } from "@/paraglide/messages";
import { resolveFilteredPrompts } from "@/server/prompt-resolution";

export interface PageToWin extends Omit<CitedPageGap, "prompt_ids"> {
	category: CitationCategory;
	promptIds: string[];
}

export interface Target extends Omit<OutreachTarget, "status"> {
	status: OutreachStatus;
	/** How often answers citing the page name the brand, since it was added against before. */
	standing: Lift;
}

export interface TargetFields {
	contactName: string | null;
	contactEmail: string | null;
	notes: string;
	pitchSubject: string | null;
	pitchBody: string | null;
}

const SCANNED_PAGES = 500;
const LISTED_PAGES = 50;

/** Own, rival and encyclopedia pages can't be pitched, and a Google result isn't anyone's page. */
export function canPitch(url: string, category: CitationCategory): boolean {
	return !["brand", "competitor", "reference"].includes(category) && !isGoogleSurfaceUrl(url);
}

async function classifierFor(brandId: string) {
	const [[brand], rivals] = await Promise.all([
		db
			.select({ website: brands.website, additionalDomains: brands.additionalDomains })
			.from(brands)
			.where(eq(brands.id, brandId)),
		db.select({ domains: competitors.domains }).from(competitors).where(eq(competitors.brandId, brandId)),
	]);
	const own = new Set([brand.website, ...(brand.additionalDomains ?? [])].map(extractDomain).filter(Boolean));
	const theirs = new Set(rivals.flatMap((rival) => rival.domains.map(extractDomain)).filter(Boolean));
	return (url: string, title: string | null) => classifyUrl(extractDomain(url), url, title, own, theirs);
}

export async function listPagesToWin(brandId: string): Promise<PageToWin[]> {
	const [scope, categoryOf] = await Promise.all([resolveFilteredPrompts(brandId, {}), classifierFor(brandId)]);
	const pages = await getPagesMissingBrand(
		brandId,
		scope.map((prompt) => prompt.id),
		SCANNED_PAGES,
	);
	return pages
		.map(({ prompt_ids, ...page }) => ({
			...page,
			promptIds: prompt_ids,
			category: categoryOf(page.url, page.title),
		}))
		.filter((page) => canPitch(page.url, page.category))
		.slice(0, LISTED_PAGES);
}

const NO_ANSWERS = { runs: 0, mentioned: 0 };

export async function listTargets(brandId: string): Promise<Target[]> {
	const [rows, standings] = await Promise.all([
		db
			.select()
			.from(outreachTargets)
			.where(eq(outreachTargets.brandId, brandId))
			.orderBy(desc(outreachTargets.updatedAt)),
		getTargetStandings(brandId),
	]);
	return rows.map((row) => {
		const { before, since } = standings.get(row.id) ?? { before: NO_ANSWERS, since: NO_ANSWERS };
		return {
			...row,
			status: row.status as OutreachStatus,
			standing: measureLift(1, { rate: rateOf(before), runs: before.runs }, since),
		};
	});
}

const ownTarget = (brandId: string, targetId: string) =>
	and(eq(outreachTargets.id, targetId), eq(outreachTargets.brandId, brandId));

async function requireTarget(brandId: string, targetId: string): Promise<OutreachTarget> {
	const [target] = await db.select().from(outreachTargets).where(ownTarget(brandId, targetId));
	if (!target) throw new Error(m.outreach_target_not_found());
	return target;
}

/** Stored as the analytics normalize it, so its citations can be found. */
export async function addTarget(
	brandId: string,
	page: { url: string; title: string | null },
): Promise<{ id: string; created: boolean }> {
	const url = normalizeUrl(page.url);
	const categoryOf = await classifierFor(brandId);
	if (!canPitch(url, categoryOf(url, page.title))) throw new Error(m.page_cant_be_pitched());
	const [created] = await db
		.insert(outreachTargets)
		.values({ brandId, url, domain: extractDomain(url), pageTitle: page.title })
		.onConflictDoNothing({ target: [outreachTargets.brandId, outreachTargets.url] })
		.returning({ id: outreachTargets.id });
	if (created) return { id: created.id, created: true };
	const [existing] = await db
		.select({ id: outreachTargets.id })
		.from(outreachTargets)
		.where(and(eq(outreachTargets.brandId, brandId), eq(outreachTargets.url, url)));
	return { id: existing.id, created: false };
}

export async function updateTarget(brandId: string, targetId: string, fields: TargetFields): Promise<OutreachTarget> {
	const [row] = await db.update(outreachTargets).set(fields).where(ownTarget(brandId, targetId)).returning();
	if (!row) throw new Error(m.outreach_target_not_found());
	return row;
}

export async function setTargetStatus(
	brandId: string,
	targetId: string,
	status: OutreachStatus,
	now = new Date(),
): Promise<OutreachTarget> {
	const contacted = status === "contacted" ? { lastContactedAt: now } : {};
	const [row] = await db
		.update(outreachTargets)
		.set({ status, ...contacted })
		.where(ownTarget(brandId, targetId))
		.returning();
	if (!row) throw new Error(m.outreach_target_not_found());
	return row;
}

export async function deleteTarget(brandId: string, targetId: string): Promise<void> {
	await db.delete(outreachTargets).where(ownTarget(brandId, targetId));
}

const MAX_ATTEMPTS = 2;
const MAX_PITCH_QUESTIONS = 5;

async function completePitch(prompt: string): Promise<Pitch> {
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		try {
			const pitch = pitchSchema.parse((await runStructuredCompletionPrompt(prompt, pitchSchema)).object);
			if (!breaksPitchRules(pitch)) return pitch;
			console.warn(`[outreach] pitch broke the rules (attempt ${attempt}/${MAX_ATTEMPTS})`);
		} catch (error) {
			console.warn(`[outreach] pitch generation failed (attempt ${attempt}/${MAX_ATTEMPTS}):`, error);
		}
	}
	throw new Error(m.couldnt_write_pitch());
}

/** Returned, not saved: it replaces the current pitch only once the reader keeps it. */
export async function draftPitch(
	brandId: string,
	targetId: string,
	from: { sender: string; contactName: string | null; notes: string },
): Promise<Pitch> {
	const target = await requireTarget(brandId, targetId);
	const [[brand], facts, scope, categoryOf] = await Promise.all([
		db.select({ name: brands.name, website: brands.website }).from(brands).where(eq(brands.id, brandId)),
		db
			.select({ topic: brandFacts.topic, statement: brandFacts.statement })
			.from(brandFacts)
			.where(eq(brandFacts.brandId, brandId)),
		resolveFilteredPrompts(brandId, {}),
		classifierFor(brandId),
	]);
	const pages = await getPagesMissingBrand(
		brandId,
		scope.map((prompt) => prompt.id),
		SCANNED_PAGES,
	);
	const gap = pages.find((page) => page.url === target.url);
	const questions = scope.filter((prompt) => gap?.prompt_ids.includes(prompt.id)).map((prompt) => prompt.value);
	return completePitch(
		pitchPrompt({
			brand,
			...from,
			page: {
				url: target.url,
				title: target.pageTitle,
				isCommunity: categoryOf(target.url, target.pageTitle) === "social",
			},
			questions: questions.slice(0, MAX_PITCH_QUESTIONS),
			rivalsNamed: gap?.rivals.slice(0, 3) ?? [],
			facts,
		}),
	);
}
