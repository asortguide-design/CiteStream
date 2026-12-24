import { createServerFn } from "@tanstack/react-start";
import { extractDomain } from "@workspace/lib/citations/domain-categories";
import { db } from "@workspace/lib/db/db";
import { brands, competitors } from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { AnalyticsScope } from "@/lib/analytics-sql";
import { requireBrandSession } from "@/lib/auth/helpers";
import { lookbackSchema } from "@/lib/lookback";
import {
	comparablePromptIds,
	comparePeriods,
	MIN_PERIOD_ANSWERS,
	type PeriodChange,
	type PeriodCounts,
	previousDays,
	type SourceOwner,
} from "@/lib/period-changes";
import { promptScopeFields, promptScopeOf } from "@/lib/prompt-scope";
import {
	getCompetitorTotals,
	getPerPromptCitationDomains,
	getPerPromptRunStats,
	getRunsByModel,
	type PerPromptRunStats,
} from "@/lib/rollup-read";
import { resolveBrandWindow } from "@/server/brand-window";
import { resolveFilteredPrompts } from "@/server/prompt-resolution";

interface ComparedPeriod {
	from: string;
	to: string;
	/** To the questions asked in both periods. */
	answers: number;
}

export interface ChangesResponse {
	current: ComparedPeriod;
	previous: ComparedPeriod;
	/** Questions asked in both periods, and those left out for running in only one. */
	comparedQuestions: number;
	skippedQuestions: number;
	/** Model ids that answered in only one of the periods, which shifts the overall figures. */
	changedModels: string[];
	enoughAnswers: boolean;
	changes: PeriodChange[];
}

async function sourceOwners(brandId: string): Promise<(domain: string) => SourceOwner> {
	const [[brand], rivals] = await Promise.all([
		db
			.select({ website: brands.website, additionalDomains: brands.additionalDomains })
			.from(brands)
			.where(eq(brands.id, brandId))
			.limit(1),
		db.select({ domains: competitors.domains }).from(competitors).where(eq(competitors.brandId, brandId)),
	]);
	const own = [brand?.website ?? "", ...(brand?.additionalDomains ?? [])].map(extractDomain).filter(Boolean);
	const theirs = rivals.flatMap((rival) => rival.domains.map(extractDomain)).filter(Boolean);
	const under = (domain: string, roots: string[]) =>
		roots.some((root) => domain === root || domain.endsWith(`.${root}`));
	return (domain) => (under(domain, own) ? "brand" : under(domain, theirs) ? "competitor" : null);
}

const runsOf = (rows: PerPromptRunStats[]) => rows.reduce((sum, row) => sum + row.runs, 0);

async function periodCounts(scope: AnalyticsScope, questions: PerPromptRunStats[]): Promise<PeriodCounts> {
	const compared = new Set(scope.promptIds);
	const [rivals, models, citations] = await Promise.all([
		getCompetitorTotals(scope),
		getRunsByModel(scope),
		getPerPromptCitationDomains(scope),
	]);
	return { questions: questions.filter((row) => compared.has(row.prompt_id)), rivals, models, citations };
}

export const getChangesFn = createServerFn({ method: "GET" })
	.validator(
		z.object({
			brandId: z.string(),
			lookback: lookbackSchema.default("1m"),
			model: z.string().optional(),
			...promptScopeFields,
			timezone: z.string().default("UTC"),
		}),
	)
	.handler(async ({ data }): Promise<ChangesResponse> => {
		await requireBrandSession(data.brandId);

		const { timezone, fromDateStr, toDateStr } = await resolveBrandWindow(data.brandId, data.lookback, data.timezone);
		const earlier = previousDays(fromDateStr, toDateStr);
		const prompts = await resolveFilteredPrompts(data.brandId, promptScopeOf(data));
		const scopeOf = (window: { from: string; to: string }, promptIds: string[]): AnalyticsScope => ({
			brandId: data.brandId,
			from: window.from,
			to: window.to,
			timezone,
			model: data.model,
			promptIds,
		});
		const now = { from: fromDateStr, to: toDateStr };
		const all = prompts.map((prompt) => prompt.id);
		const [ranBefore, ranAfter] = await Promise.all([
			getPerPromptRunStats(scopeOf(earlier, all)),
			getPerPromptRunStats(scopeOf(now, all)),
		]);
		const compared = comparablePromptIds(ranBefore, ranAfter);
		const [before, after, ownerOf] = await Promise.all([
			periodCounts(scopeOf(earlier, compared), ranBefore),
			periodCounts(scopeOf(now, compared), ranAfter),
			sourceOwners(data.brandId),
		]);
		const previous = { from: earlier.from, to: earlier.to, answers: runsOf(before.questions) };
		const current = { ...now, answers: runsOf(after.questions) };
		const enoughAnswers = Math.min(previous.answers, current.answers) >= MIN_PERIOD_ANSWERS;
		const [modelsBefore, modelsAfter] = [before, after].map((period) => new Set(period.models.map((row) => row.model)));
		const models = new Set([...modelsBefore, ...modelsAfter]);
		return {
			current,
			previous,
			comparedQuestions: compared.length,
			skippedQuestions: new Set([...ranBefore, ...ranAfter].map((row) => row.prompt_id)).size - compared.length,
			changedModels: [...models].filter((model) => !modelsBefore.has(model) || !modelsAfter.has(model)),
			enoughAnswers,
			changes: enoughAnswers ? comparePeriods({ prompts, before, after, ownerOf }) : [],
		};
	});
