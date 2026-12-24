/**
 * Watches each question for a rival passing the brand, or the brand being named much less, and puts
 * what it finds on the action board.
 */
import { and, eq, gte, inArray, like, or, sql } from "drizzle-orm";
import { isRealMove, MIN_ANSWERS, share } from "./compare-shares";
import { suggestFormat } from "./content/formats";
import { getAutopilotSettings } from "./content/plan";
import { db } from "./db/db";
import { brandActions, contentDrafts, plannedPages, prompts } from "./db/schema";

/** The shortest that holds enough answers is used, so a brand asked often hears sooner. */
export const SIGNAL_WINDOWS_DAYS = [7, 14] as const;
const MIN_MOVE = 0.1;
/** A question that was signalled stays quiet this long, unless its action is still open anyway. */
const QUIET_DAYS = 28;
const MAX_PER_CHECK = 3;

export interface QuestionCounts {
	answers: number;
	brand: number;
	/** Answers naming each rival. */
	rivals: Record<string, number>;
}

export interface QuestionPeriods {
	promptId: string;
	question: string;
	days: number;
	before: QuestionCounts;
	after: QuestionCounts;
}

export interface Signal {
	kind: "overtaken" | "dropped";
	promptId: string;
	question: string;
	days: number;
	rival: { name: string; before: number; after: number } | null;
	brand: { before: number; after: number };
	importance: number;
}

/** The most serious thing that happened to one question, if anything did. */
export function readSignal({ promptId, question, days, before, after }: QuestionPeriods): Signal | null {
	const [was, now] = [share(before.brand, before.answers), share(after.brand, after.answers)];
	const brandMoved = isRealMove(was, now, MIN_ANSWERS, MIN_MOVE);
	const brand = { before: was.mean, after: now.mean };

	const passed = Object.entries(after.rivals).flatMap(([name, hits]) => {
		const from = share(before.rivals[name] ?? 0, before.answers);
		const to = share(hits, after.answers);
		const passedNow = from.mean <= was.mean && was.mean > 0 && to.mean - now.mean >= MIN_MOVE - 1e-9;
		const fell = brandMoved && now.mean < was.mean;
		const rose = to.mean > from.mean && isRealMove(from, to, MIN_ANSWERS, MIN_MOVE);
		return passedNow && (fell || rose) ? [{ name, before: from.mean, after: to.mean }] : [];
	});
	const [rival] = passed.sort((a, b) => b.after - a.after || a.name.localeCompare(b.name));
	if (rival) {
		return { kind: "overtaken", promptId, question, days, rival, brand, importance: 1 + rival.after - now.mean };
	}
	if (brandMoved && now.mean < was.mean) {
		return { kind: "dropped", promptId, question, days, rival: null, brand, importance: was.mean - now.mean };
	}
	return null;
}

const percent = (rate: number) => `${Math.round(rate * 100)}%`;

export function describeSignal({ kind, question, days, rival, brand }: Signal): { title: string; detail: string } {
	const [now, was] = [`In the last ${days} days`, `in the ${days} days before`];
	if (kind === "overtaken" && rival) {
		return {
			title: `${rival.name} passed you on “${question}”`,
			detail: `${now}, AI answers to this question named ${rival.name} ${percent(rival.after)} of the time and you ${percent(brand.after)}. It was ${percent(rival.before)} and ${percent(brand.before)} ${was}.`,
		};
	}
	return {
		title: `You're named less on “${question}”`,
		detail: `${now}, AI answers to this question named you ${percent(brand.after)} of the time, down from ${percent(brand.before)} ${was}.`,
	};
}

type CountRow = { prompt_id: string; model: string; later: boolean; answers: number; brand: number };
type RivalRow = { prompt_id: string; model: string; later: boolean; name: string; answers: number };

/** Counts for each question, over the assistants that answered it in both halves of the window. */
async function readPeriods(brandId: string, days: number): Promise<QuestionPeriods[]> {
	const since = sql`bucket >= now() - make_interval(days => ${days * 2}::int)`;
	const later = sql`bucket >= now() - make_interval(days => ${days}::int)`;
	const [questions, counts, rivals] = await Promise.all([
		db
			.select({ id: prompts.id, value: prompts.value })
			.from(prompts)
			.where(and(eq(prompts.brandId, brandId), eq(prompts.enabled, true))),
		db.execute<CountRow>(sql`
			SELECT prompt_id, model, (${later}) AS later, sum(runs)::int AS answers, sum(brand_mentioned_runs)::int AS brand
			FROM rollup_prompt_runs
			WHERE brand_id = ${brandId} AND ${since}
			GROUP BY 1, 2, 3
		`),
		db.execute<RivalRow>(sql`
			SELECT prompt_id, model, (${later}) AS later, competitor_name AS name, sum(runs)::int AS answers
			FROM rollup_competitor_mentions
			WHERE brand_id = ${brandId} AND ${since}
			GROUP BY 1, 2, 3, 4
		`),
	]);
	const keyOf = (row: { prompt_id: string; model: string }) => `${row.prompt_id} ${row.model}`;
	const halves = new Map<string, number>();
	for (const row of counts.rows) halves.set(keyOf(row), (halves.get(keyOf(row)) ?? 0) + 1);
	const inBoth = (row: { prompt_id: string; model: string }) => halves.get(keyOf(row)) === 2;

	const periods = new Map(
		questions.map(({ id, value }) => [
			id,
			{
				promptId: id,
				question: value,
				days,
				before: { answers: 0, brand: 0, rivals: {} } as QuestionCounts,
				after: { answers: 0, brand: 0, rivals: {} } as QuestionCounts,
			},
		]),
	);
	const sideOf = (row: { prompt_id: string; later: boolean }) =>
		periods.get(row.prompt_id)?.[row.later ? "after" : "before"];
	for (const row of counts.rows.filter(inBoth)) {
		const side = sideOf(row);
		if (!side) continue;
		side.answers += row.answers;
		side.brand += row.brand;
	}
	for (const row of rivals.rows.filter(inBoth)) {
		const side = sideOf(row);
		if (side) side.rivals[row.name] = (side.rivals[row.name] ?? 0) + row.answers;
	}
	return [...periods.values()];
}

const enough = ({ before, after }: QuestionPeriods) => Math.min(before.answers, after.answers) >= MIN_ANSWERS;

export async function findSignals(brandId: string): Promise<Signal[]> {
	const byQuestion = new Map<string, QuestionPeriods>();
	for (const days of SIGNAL_WINDOWS_DAYS) {
		for (const period of await readPeriods(brandId, days)) {
			if (enough(period) && !byQuestion.has(period.promptId)) byQuestion.set(period.promptId, period);
		}
	}
	return [...byQuestion.values()]
		.flatMap((period) => readSignal(period) ?? [])
		.sort((a, b) => b.importance - a.importance || a.promptId.localeCompare(b.promptId));
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
const keyPrefix = (promptId: string) => `signal:${promptId}:`;

async function wasRaised(brandId: string, promptId: string): Promise<boolean> {
	const [recent] = await db
		.select({ id: brandActions.id })
		.from(brandActions)
		.where(
			and(
				eq(brandActions.brandId, brandId),
				like(brandActions.sourceKey, `${keyPrefix(promptId)}%`),
				or(inArray(brandActions.status, ["todo", "doing"]), gte(brandActions.createdAt, daysAgo(QUIET_DAYS))),
			),
		)
		.limit(1);
	return recent !== undefined;
}

/** Whether a page for this question is already waiting, or was started lately. */
async function hasPage(brandId: string, promptId: string): Promise<boolean> {
	const [waiting, drafts] = await Promise.all([
		db.$count(
			plannedPages,
			and(
				eq(plannedPages.brandId, brandId),
				inArray(plannedPages.status, ["queued", "writing"]),
				sql`${promptId}::uuid = any(${plannedPages.promptIds})`,
			),
		),
		db.$count(
			contentDrafts,
			and(
				eq(contentDrafts.brandId, brandId),
				gte(contentDrafts.createdAt, daysAgo(QUIET_DAYS)),
				sql`${promptId}::uuid = any(${contentDrafts.promptIds})`,
			),
		),
	]);
	return waiting + drafts > 0;
}

/** Null when this signal is on the board already. */
async function addAction(brandId: string, signal: Signal): Promise<string | null> {
	const [action] = await db
		.insert(brandActions)
		.values({
			brandId,
			...describeSignal(signal),
			category: signal.kind === "overtaken" ? "creation" : "existing-content",
			source: "signal",
			sourceKey: `${keyPrefix(signal.promptId)}${new Date().toISOString().slice(0, 10)}`,
			priority: signal.kind === "overtaken" ? "high" : "medium",
			promptIds: [signal.promptId],
		})
		.onConflictDoNothing({ target: [brandActions.brandId, brandActions.sourceKey] })
		.returning({ id: brandActions.id });
	return action?.id ?? null;
}

const queuePage = (brandId: string, signal: Signal, actionId: string) =>
	db.insert(plannedPages).values({
		brandId,
		promptIds: [signal.promptId],
		format: suggestFormat(signal.question),
		note: signal.rival
			? `Answers to this question now name ${signal.rival.name} more often than us. Make the case for us wherever the facts support it.`
			: "Answers to this question name us less often than they did. Make the case for us wherever the facts support it.",
		actionId,
	});

/** Adds an action for each new signal, and queues a page for it when the brand asked for that. */
export async function raiseSignals(brandId: string): Promise<{ raised: number; queued: number }> {
	const { signalDrafts } = await getAutopilotSettings(brandId);
	const counts = { raised: 0, queued: 0 };
	for (const signal of await findSignals(brandId)) {
		if (counts.raised === MAX_PER_CHECK) break;
		if (await wasRaised(brandId, signal.promptId)) continue;
		const actionId = await addAction(brandId, signal);
		if (!actionId) continue;
		counts.raised++;
		if (signalDrafts && !(await hasPage(brandId, signal.promptId))) {
			await queuePage(brandId, signal, actionId);
			counts.queued++;
		}
	}
	return counts;
}
