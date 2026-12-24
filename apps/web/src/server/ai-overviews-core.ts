import { parseScrapeTargets } from "@workspace/config/scrape-targets";
import { extractDomain } from "@workspace/lib/citations/domain-categories";
import { db } from "@workspace/lib/db/db";
import { brands } from "@workspace/lib/db/schema";
import { eq, sql } from "drizzle-orm";
import {
	AI_OVERVIEW_MODEL,
	type AiOverviewSources,
	type AiVisits,
	type AiVisitsWindow,
	aiVisitsWindow,
	buildAiVisits,
} from "@/lib/ai-overviews";
import { type AnalyticsScope, queryPg, scopeFilter } from "@/lib/analytics-sql";
import type { LookbackPeriod } from "@/lib/lookback";
import type { PromptScope } from "@/lib/prompt-scope";
import { resolveTimezone } from "@/lib/timezone-utils";
import { m } from "@/paraglide/messages";
import { type DashboardSummaryResponse, getDashboardSummary } from "@/server/dashboard-core";
import { GoogleApiError } from "@/server/google-api";
import { resolveFilteredPrompts } from "@/server/prompt-resolution";
import { fetchAiVisits } from "@/server/search-console";
import { consoleProblemMessage, getSearchSettings, openConsole } from "@/server/search-settings";

function canTrackAnswers(): boolean {
	try {
		return parseScrapeTargets(process.env.SCRAPE_TARGETS).some((target) => target.model === AI_OVERVIEW_MODEL);
	} catch {
		return false;
	}
}

export async function getAiOverviewSources(brandId: string): Promise<AiOverviewSources> {
	const settings = await getSearchSettings(brandId);
	return {
		searchConsole: { on: settings.searchConsoleOn, connected: settings.propertyUrl !== null },
		canTrackAnswers: canTrackAnswers(),
	};
}

export interface AiVisitsReport {
	window: AiVisitsWindow;
	/** Null when Google has shown the site in no AI answer it can report on. */
	visits: AiVisits | null;
}

/** Asked of Google each time rather than stored: it's free, and Google itself keeps the history. */
export async function getAiVisits(brandId: string, lookback: LookbackPeriod): Promise<AiVisitsReport | null> {
	const window = aiVisitsWindow(lookback, new Date());
	if (!window) return null;
	const { searchConsoleOn, propertyUrl, accountEmail } = await getSearchSettings(brandId);
	if (!searchConsoleOn || !propertyUrl) throw new Error(m.console_not_connected());
	try {
		const rows = await fetchAiVisits(await openConsole(brandId), propertyUrl, window);
		return { window, visits: rows.ai.length > 0 ? buildAiVisits(window, rows) : null };
	} catch (error) {
		if (!(error instanceof GoogleApiError)) throw error;
		console.error("[ai-overviews] Search Console failed", { brandId, message: error.message });
		const [brand] = await db.select({ website: brands.website }).from(brands).where(eq(brands.id, brandId));
		throw new Error(consoleProblemMessage(error.problem, accountEmail ?? "", extractDomain(brand?.website ?? "")));
	}
}

export interface AiOverviewSummary extends DashboardSummaryResponse {
	/** Searches where Google showed an AI Overview; the rest had none to be named in. */
	overviewsShown: number;
}

/** A search without an AI Overview is saved as a run with no text. */
async function countOverviewsShown(scope: AnalyticsScope): Promise<number> {
	const [row] = await queryPg<{ shown: number }>(sql`
		SELECT count(*)::int AS shown
		FROM prompt_runs pr
		JOIN run_extractions extraction ON extraction.run_id = pr.id
		WHERE ${scopeFilter(scope, { time: "created_at", alias: "pr" })}
			AND extraction.text_content IS NOT NULL
	`);
	return row.shown;
}

export async function getAiOverviewSummary(
	brandId: string,
	options: { lookback: LookbackPeriod; timezone: string; scope: PromptScope },
): Promise<AiOverviewSummary> {
	const { lookback, timezone, scope } = options;
	const [summary, prompts] = await Promise.all([
		getDashboardSummary(brandId, {
			lookback,
			timezone,
			filters: { ...scope, model: AI_OVERVIEW_MODEL },
			fromFirstAnswer: true,
		}),
		resolveFilteredPrompts(brandId, scope),
	]);
	const { dates } = summary.landscape;
	const overviewsShown = await countOverviewsShown({
		brandId,
		from: dates[0],
		to: dates[dates.length - 1],
		timezone: resolveTimezone(timezone),
		promptIds: prompts.map((prompt) => prompt.id),
		model: AI_OVERVIEW_MODEL,
	});
	return { ...summary, overviewsShown };
}
