import { sql } from "drizzle-orm";
import { queryPg, uuidList } from "@/lib/analytics-sql";
import { type AnswerCount, BASELINE_DAYS } from "@/lib/lift";

const counts = sql`
	coalesce(sum(r.runs), 0)::int AS runs,
	coalesce(sum(r.brand_mentioned_runs), 0)::int AS mentioned`;

/** Answers to `promptIds` in the 30 days up to `until`. */
export async function getAnswersBefore(brandId: string, promptIds: string[], until: Date): Promise<AnswerCount> {
	if (promptIds.length === 0) return { runs: 0, mentioned: 0 };
	const end = sql`${until.toISOString()}::timestamptz`;
	const [row] = await queryPg<AnswerCount>(sql`
		SELECT ${counts}
		FROM rollup_prompt_runs r
		WHERE r.brand_id = ${brandId}
			AND r.prompt_id IN (${uuidList(promptIds)})
			AND r.bucket >= ${end} - make_interval(days => ${BASELINE_DAYS})
			AND r.bucket < ${end}
	`);
	return row;
}

/** Answers to each finished action's prompts since it was finished. */
export async function getAnswersSinceDone(brandId: string): Promise<Map<string, AnswerCount>> {
	const rows = await queryPg<AnswerCount & { id: string }>(sql`
		SELECT a.id, ${counts}
		FROM brand_actions a
		JOIN rollup_prompt_runs r
			ON r.brand_id = a.brand_id AND r.prompt_id = ANY(a.prompt_ids) AND r.bucket >= a.completed_at
		WHERE a.brand_id = ${brandId} AND a.status = 'done'
		GROUP BY a.id
	`);
	return new Map(rows.map(({ id, ...count }) => [id, count]));
}
