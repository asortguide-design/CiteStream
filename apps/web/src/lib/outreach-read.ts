import { sql } from "drizzle-orm";
import { queryPg, uuidList } from "@/lib/analytics-sql";
import type { AnswerCount } from "@/lib/lift";

export interface CitedPageGap {
	url: string;
	domain: string;
	title: string | null;
	/** Answers citing it. */
	answers: number;
	/** Of those, the ones naming a rival and not the brand. */
	missed: number;
	/** Of those, the ones naming the brand. */
	named: number;
	/** Named in the missed answers, most often first. */
	rivals: string[];
	/** Prompts whose answers miss the brand. */
	prompt_ids: string[];
}

/** Pages cited in the last 30 days by answers that name a rival and not the brand. */
export async function getPagesMissingBrand(
	brandId: string,
	promptIds: string[],
	limit: number,
): Promise<CitedPageGap[]> {
	if (promptIds.length === 0) return [];
	return queryPg<CitedPageGap>(sql`
		WITH
			cited AS (
				SELECT DISTINCT
					c.page_id,
					c.prompt_run_id AS run_id,
					c.prompt_id,
					rm.brand_mentioned,
					rm.competitors_mentioned,
					NOT rm.brand_mentioned AND cardinality(rm.competitors_mentioned) > 0 AS missed
				FROM citations c
				JOIN run_mentions rm ON rm.run_id = c.prompt_run_id
				WHERE c.brand_id = ${brandId}
					AND c.prompt_id IN (${uuidList(promptIds)})
					AND c.created_at >= now() - interval '30 days'
			),
			pages AS (
				SELECT
					page_id,
					count(*)::int AS answers,
					count(*) FILTER (WHERE missed)::int AS missed,
					count(*) FILTER (WHERE brand_mentioned)::int AS named,
					array_agg(DISTINCT prompt_id::text) FILTER (WHERE missed) AS prompt_ids
				FROM cited
				GROUP BY page_id
				HAVING count(*) FILTER (WHERE missed) > 0
				ORDER BY missed DESC
				LIMIT ${limit}
			)
		SELECT
			cp.url,
			cp.domain,
			cp.title,
			p.answers,
			p.missed,
			p.named,
			p.prompt_ids,
			ARRAY(
				SELECT rival
				FROM cited c, unnest(c.competitors_mentioned) AS rival
				WHERE c.page_id = p.page_id AND c.missed
				GROUP BY rival
				ORDER BY count(*) DESC, rival
			) AS rivals
		FROM pages p
		JOIN cited_pages cp ON cp.id = p.page_id
		ORDER BY p.missed DESC, cp.url
	`);
}

export interface PageStanding {
	/** Answers citing the page in the 30 days before it was added. */
	before: AnswerCount;
	/** The same since then, or over the last 30 days once that's shorter. */
	since: AnswerCount;
}

/** How often answers citing each outreach target name the brand, by target id. */
export async function getTargetStandings(brandId: string): Promise<Map<string, PageStanding>> {
	const rows = await queryPg<{
		id: string;
		before_runs: number;
		before_mentioned: number;
		since_runs: number;
		since_mentioned: number;
	}>(sql`
		WITH cited AS (
			SELECT DISTINCT
				t.id,
				c.prompt_run_id,
				rm.brand_mentioned,
				c.created_at < t.created_at AND c.created_at >= t.created_at - interval '30 days' AS is_before,
				c.created_at >= greatest(t.created_at, now() - interval '30 days') AS is_since
			FROM outreach_targets t
			JOIN cited_pages cp ON cp.url = t.url
			JOIN citations c ON c.page_id = cp.id AND c.brand_id = t.brand_id
			JOIN run_mentions rm ON rm.run_id = c.prompt_run_id
			WHERE t.brand_id = ${brandId}
				AND c.prompt_id IN (SELECT id FROM prompts WHERE brand_id = ${brandId})
		)
		SELECT
			id,
			count(*) FILTER (WHERE is_before)::int AS before_runs,
			count(*) FILTER (WHERE is_before AND brand_mentioned)::int AS before_mentioned,
			count(*) FILTER (WHERE is_since)::int AS since_runs,
			count(*) FILTER (WHERE is_since AND brand_mentioned)::int AS since_mentioned
		FROM cited
		GROUP BY id
	`);
	return new Map(
		rows.map((row) => [
			row.id,
			{
				before: { runs: row.before_runs, mentioned: row.before_mentioned },
				since: { runs: row.since_runs, mentioned: row.since_mentioned },
			},
		]),
	);
}
