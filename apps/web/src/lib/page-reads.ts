import { normalizeUrl } from "@workspace/lib/citations/domain-categories";
import { sql } from "drizzle-orm";
import { queryPg, uuidList } from "@/lib/analytics-sql";

export interface PageCitations {
	/** Citations in the last 30 days. */
	recent: number;
	total: number;
}

const textList = (values: string[]) =>
	sql.join(
		values.map((value) => sql`${value}`),
		sql`, `,
	);

/** How often AI answers for the brand cite each URL, keyed by the URL as given; uncited ones are zero. */
export async function getPageCitations(brandId: string, urls: string[]): Promise<Map<string, PageCitations>> {
	if (urls.length === 0) return new Map();
	const rows = await queryPg<PageCitations & { url: string }>(sql`
		SELECT
			cp.url,
			coalesce(sum(rcu.citations) FILTER (WHERE rcu.bucket >= now() - interval '30 days'), 0)::int AS recent,
			sum(rcu.citations)::int AS total
		FROM rollup_citation_pages cp
		JOIN rollup_citation_urls rcu ON rcu.brand_id = cp.brand_id AND rcu.page_id = cp.page_id
		WHERE cp.brand_id = ${brandId} AND cp.url IN (${textList(urls.map(normalizeUrl))})
		GROUP BY cp.url
	`);
	const byUrl = new Map(rows.map(({ url, recent, total }) => [url, { recent, total }]));
	return new Map(urls.map((url) => [url, byUrl.get(normalizeUrl(url)) ?? { recent: 0, total: 0 }]));
}

export interface AnswerExcerpt {
	prompt_id: string;
	model: string;
	text_content: string;
}

/** The newest answers to each prompt. */
export async function getLatestAnswers(brandId: string, promptIds: string[], perPrompt: number) {
	if (promptIds.length === 0) return [];
	return queryPg<AnswerExcerpt>(sql`
		SELECT prompt_id, model, text_content
		FROM (
			SELECT
				pr.prompt_id,
				pr.model,
				re.text_content,
				row_number() OVER (PARTITION BY pr.prompt_id ORDER BY pr.created_at DESC) AS nth
			FROM prompt_runs pr
			JOIN run_extractions re ON re.run_id = pr.id
			WHERE pr.brand_id = ${brandId}
				AND pr.prompt_id IN (${uuidList(promptIds)})
				AND pr.created_at >= now() - interval '30 days'
				AND re.text_content <> ''
		) latest
		WHERE nth <= ${perPrompt}
	`);
}
