/** What the Overview page shows, and the Google AI Overviews page for that one model. */

import { brandOf, LANDSCAPE_METRICS, type Landscape, type LandscapeMetric } from "@/lib/landscape";
import type { LookbackPeriod } from "@/lib/lookback";
import { type RivalAhead, rivalAhead } from "@/lib/overview-headline";
import { getFirstRunAt, getMentionTotals, getPerPromptDailyCompetitors, getPerPromptRunStats } from "@/lib/rollup-read";
import { calendarDayInTimezone } from "@/lib/timezone-utils";
import { type AnalyticsFilters, getCompetitiveLandscape } from "@/server/analytics-core";
import { resolveBrandWindow } from "@/server/brand-window";
import { resolveFilteredPrompts } from "@/server/prompt-resolution";

export interface OverviewCard {
	/** The latest plotted point, so the number matches the right end of the card's line. */
	value: number | null;
	/** From the first plotted point of the period to the last; null with fewer than two. */
	change: number | null;
	series: { date: string; value: number | null }[];
}

export interface DashboardSummaryResponse {
	totalPrompts: number;
	totalRuns: number;
	lastUpdatedAt: string | null;
	/** Shares are fractions of 1; position is an average place, 1 being named first. */
	cards: Record<LandscapeMetric, OverviewCard>;
	landscape: Landscape;
	/** Over every answer in the period; null when no rival leads the brand on any question. */
	rivalAhead: RivalAhead | null;
}

function card(series: OverviewCard["series"]): OverviewCard {
	const plotted = series.filter((point) => point.value !== null);
	const first = plotted[0]?.value ?? null;
	const last = plotted.at(-1)?.value ?? null;
	return {
		value: last,
		change: plotted.length > 1 && first !== null && last !== null ? last - first : null,
		series,
	};
}

export async function getDashboardSummary(
	brandId: string,
	{
		lookback,
		timezone: asked,
		filters,
		fromFirstAnswer = false,
	}: {
		lookback: LookbackPeriod;
		timezone: string;
		filters: AnalyticsFilters;
		/** Starts the lines at the first answer, instead of drawing it back over the days before there was one. */
		fromFirstAnswer?: boolean;
	},
): Promise<DashboardSummaryResponse> {
	const { timezone, fromDateStr, toDateStr } = await resolveBrandWindow(brandId, lookback, asked);
	const prompts = await resolveFilteredPrompts(brandId, filters);
	const scopeFrom = (from: string) => ({
		from,
		to: toDateStr,
		timezone,
		brandId,
		promptIds: prompts.map((prompt) => prompt.id),
		model: filters.model,
	});
	const firstRunAt = fromFirstAnswer && prompts.length > 0 ? await getFirstRunAt(scopeFrom(fromDateStr)) : null;
	const scope = scopeFrom(firstRunAt ? calendarDayInTimezone(timezone, new Date(firstRunAt)) : fromDateStr);

	const [landscape, totals, perPrompt, perPromptRivals] = await Promise.all([
		getCompetitiveLandscape(brandId, { from: scope.from, to: scope.to, timezone }, filters),
		getMentionTotals(scope),
		getPerPromptRunStats(scope),
		getPerPromptDailyCompetitors(scope),
	]);
	// Every card is the brand's own line in the landscape, so each matches its row and its page.
	const brand = brandOf(landscape);
	const cards = Object.fromEntries(
		LANDSCAPE_METRICS.map((metric) => [
			metric,
			card(landscape.dates.map((date, i) => ({ date, value: brand.series[metric][i] }))),
		]),
	) as DashboardSummaryResponse["cards"];

	return {
		totalPrompts: prompts.length,
		totalRuns: totals.runs,
		lastUpdatedAt: totals.last_run_at,
		cards,
		landscape,
		rivalAhead: rivalAhead(perPrompt, perPromptRivals),
	};
}
