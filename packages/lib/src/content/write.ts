import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../db/db";
import { brandFacts, brands, competitors, prompts } from "../db/schema";
import { withinBudget } from "../library/points";
import { allLibraryPoints } from "../library/read";
import { runStructuredCompletionPrompt } from "../onboarding";
import { getWebsiteExcerpt } from "../website-excerpt";
import {
	type DraftBrief,
	type DraftGrounding,
	type DraftRequest,
	draftPrompt,
	type GeneratedDraft,
	generatedDraftSchema,
	groundDraft,
} from "./prompt";

const ANSWERS_PER_QUESTION = 3;
const ANSWER_CHARS = 1800;
const WEBSITE_CHARS = 8000;
const WEBSITE_TIMEOUT_MS = 12_000;
const MAX_CITED_PAGES = 12;
const WRITING_NOTES_CHARS = 20_000;
const MAX_ATTEMPTS = 2;

/** The page still gets written, with more gaps, when the site is slow or down. */
async function websiteText(url: string): Promise<string> {
	const timeout = new Promise<string>((resolve) => setTimeout(resolve, WEBSITE_TIMEOUT_MS, ""));
	const text = await Promise.race([getWebsiteExcerpt(url).catch(() => ""), timeout]);
	return text.slice(0, WEBSITE_CHARS);
}

const uuidList = (ids: string[]) =>
	sql.join(
		ids.map((id) => sql`${id}::uuid`),
		sql`, `,
	);

/** The newest answers to each prompt. */
async function latestAnswers(brandId: string, promptIds: string[]) {
	const { rows } = await db.execute<{ prompt_id: string; text_content: string }>(sql`
		SELECT prompt_id, text_content
		FROM (
			SELECT
				pr.prompt_id,
				re.text_content,
				row_number() OVER (PARTITION BY pr.prompt_id ORDER BY pr.created_at DESC) AS nth
			FROM prompt_runs pr
			JOIN run_extractions re ON re.run_id = pr.id
			WHERE pr.brand_id = ${brandId}
				AND pr.prompt_id IN (${uuidList(promptIds)})
				AND pr.created_at >= now() - interval '30 days'
				AND re.text_content <> ''
		) latest
		WHERE nth <= ${ANSWERS_PER_QUESTION}
	`);
	return rows;
}

/** The pages those answers cited most in the last 30 days. */
async function citedPages(brandId: string, promptIds: string[]) {
	const { rows } = await db.execute<{ url: string; title: string | null }>(sql`
		SELECT cp.url, max(cp.title) AS title
		FROM rollup_citation_urls rcu
		JOIN rollup_citation_pages cp ON cp.brand_id = rcu.brand_id AND cp.page_id = rcu.page_id
		WHERE rcu.brand_id = ${brandId}
			AND rcu.prompt_id IN (${uuidList(promptIds)})
			AND rcu.bucket >= now() - interval '30 days'
		GROUP BY cp.url
		ORDER BY sum(rcu.citations) DESC, cp.url
		LIMIT ${MAX_CITED_PAGES}
	`);
	return rows.map(({ url, title }) => ({ url, title }));
}

async function gatherGrounding(brandId: string, promptIds: string[]): Promise<DraftGrounding> {
	const [[brand], rivals, facts, questions, answers, pages, notes] = await Promise.all([
		db.select({ name: brands.name, website: brands.website }).from(brands).where(eq(brands.id, brandId)),
		db.select({ name: competitors.name }).from(competitors).where(eq(competitors.brandId, brandId)),
		db
			.select({ topic: brandFacts.topic, statement: brandFacts.statement, sourceUrl: brandFacts.sourceUrl })
			.from(brandFacts)
			.where(eq(brandFacts.brandId, brandId)),
		db
			.select({ id: prompts.id, text: prompts.value, city: prompts.city })
			.from(prompts)
			.where(and(eq(prompts.brandId, brandId), inArray(prompts.id, promptIds))),
		latestAnswers(brandId, promptIds),
		citedPages(brandId, promptIds),
		allLibraryPoints(),
	]);
	return {
		brand,
		rivals: rivals.map((rival) => rival.name),
		facts,
		website: await websiteText(brand.website),
		questions: questions.map(({ id, text, city }) => ({
			text,
			...(city ? { askedFrom: city } : {}),
			answers: answers.filter((a) => a.prompt_id === id).map((a) => a.text_content.slice(0, ANSWER_CHARS)),
		})),
		citedPages: pages,
		writingNotes: withinBudget(notes, WRITING_NOTES_CHARS).map((note) => note.point),
	};
}

async function complete(prompt: string): Promise<{ draft: GeneratedDraft; model: string | null }> {
	let failure: unknown;
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		try {
			const result = await runStructuredCompletionPrompt(prompt, generatedDraftSchema);
			return { draft: generatedDraftSchema.parse(result.object), model: result.modelVersion ?? null };
		} catch (error) {
			failure = error;
			console.warn(`[content] draft generation failed (attempt ${attempt}/${MAX_ATTEMPTS}):`, error);
		}
	}
	throw failure;
}

export interface WrittenDraft {
	title: string;
	body: string;
	brief: DraftBrief;
	model: string | null;
}

/** `promptIds` must already be the brand's own, and at least one. */
export async function writeDraft(brandId: string, promptIds: string[], request: DraftRequest): Promise<WrittenDraft> {
	const grounding = await gatherGrounding(brandId, promptIds);
	const { draft, model } = await complete(draftPrompt(request, grounding));
	const { title, body, brief } = groundDraft(draft, grounding);
	return { title, body, brief: { ...brief, note: request.note || undefined }, model };
}
