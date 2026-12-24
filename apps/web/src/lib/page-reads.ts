import { normalizeUrl } from "@workspace/lib/citations/domain-categories";
import { sql } from "drizzle-orm";
import { queryPg } from "@/lib/analytics-sql";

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
