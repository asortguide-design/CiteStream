/**
 * The Google AI Overviews page has two sources that measure different things, so their figures are
 * never added together:
 *  - Search Console: how often Google's AI answers showed the brand's own site, and the clicks.
 *  - DataForSEO: what the AI Overview says for each tracked prompt, and which rivals it names.
 */
import { generateDateRange, getDaysFromLookback } from "@/lib/chart-utils";
import { type LookbackPeriod, parseCustomLookback } from "@/lib/lookback";
import type { SearchProvider } from "@/lib/search-data";

/** The id DataForSEO's AI Overview answers are saved under. */
export const AI_OVERVIEW_MODEL = "google-ai-overview";

/** Google has no AI figures from before this day. */
export const AI_FIGURES_START = "2026-05-18";
/** Search Console finishes counting a day two to three days later. */
const SETTLING_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const isoDay = (at: number) => new Date(at).toISOString().slice(0, 10);
const shiftDay = (day: string, days: number) => isoDay(Date.parse(day) + days * DAY_MS);

export interface AiVisitsWindow {
	from: string;
	to: string;
	days: number;
	/** First day of the equally long period before; null when it would start before Google's figures do. */
	previousFrom: string | null;
}

/** The days to ask Google about; null when the chosen range holds none it has counted. */
export function aiVisitsWindow(lookback: LookbackPeriod, now: Date): AiVisitsWindow | null {
	const settled = isoDay(now.getTime() - SETTLING_DAYS * DAY_MS);
	const custom = parseCustomLookback(lookback);
	const to = custom?.to && custom.to < settled ? custom.to : settled;
	const openStart = lookback === "all" || (custom !== null && !custom.from);
	const asked = openStart ? AI_FIGURES_START : (custom?.from ?? shiftDay(to, 1 - getDaysFromLookback(lookback)));
	const from = asked < AI_FIGURES_START ? AI_FIGURES_START : asked;
	if (from > to) return null;
	const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
	const before = shiftDay(from, -days);
	return { from, to, days, previousFrom: before < AI_FIGURES_START ? null : before };
}

/** One line of a Search Console report: a day, a page, a country or a device. */
export interface VisitRow {
	key: string;
	clicks: number;
	impressions: number;
}

export const AI_VISIT_METRICS = ["clicks", "impressions", "clickRate", "clickShare"] as const;
export type AiVisitMetric = (typeof AI_VISIT_METRICS)[number];

export interface AiVisitFigure {
	/** Rates are fractions of 1; null when there was nothing to divide by. */
	value: number | null;
	/** The same figure over the period before; null when that can't be compared. */
	before: number | null;
	series: { date: string; value: number | null }[];
}

export interface AiVisits {
	dates: string[];
	figures: Record<AiVisitMetric, AiVisitFigure>;
	pages: VisitRow[];
	countries: VisitRow[];
	devices: VisitRow[];
}

interface Counts {
	clicks: number;
	impressions: number;
	/** Every click from Google Search, the AI ones included. */
	allClicks: number;
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null);

const MEASURES: Record<AiVisitMetric, (counts: Counts) => number | null> = {
	clicks: (counts) => counts.clicks,
	impressions: (counts) => counts.impressions,
	clickRate: (counts) => ratio(counts.clicks, counts.impressions),
	clickShare: (counts) => ratio(counts.clicks, counts.allClicks),
};

const total = (days: Counts[]): Counts =>
	days.reduce(
		(sum, day) => ({
			clicks: sum.clicks + day.clicks,
			impressions: sum.impressions + day.impressions,
			allClicks: sum.allClicks + day.allClicks,
		}),
		{ clicks: 0, impressions: 0, allClicks: 0 },
	);

/** `ai` and `all` are daily rows reaching back over the period before, when there is one. */
export function buildAiVisits(
	window: AiVisitsWindow,
	rows: Pick<AiVisits, "pages" | "countries" | "devices"> & { ai: VisitRow[]; all: VisitRow[] },
): AiVisits {
	const aiByDay = new Map(rows.ai.map((row) => [row.key, row]));
	const allByDay = new Map(rows.all.map((row) => [row.key, row]));
	// Google leaves out a day with nothing to report, so a missing day counts as zero.
	const countsOn = (day: string): Counts => ({
		clicks: aiByDay.get(day)?.clicks ?? 0,
		impressions: aiByDay.get(day)?.impressions ?? 0,
		allClicks: allByDay.get(day)?.clicks ?? 0,
	});

	// Days before Google knew the site are unknown rather than zero, so the lines start at its first figures
	// and there is nothing to compare them with.
	const firstKnown = [...aiByDay.keys(), ...allByDay.keys()].sort()[0] ?? window.to;
	const from = firstKnown > window.from ? firstKnown : window.from;
	const dates = generateDateRange(new Date(from), new Date(window.to));
	const { previousFrom } = window;
	const previous =
		previousFrom && firstKnown < window.from
			? generateDateRange(new Date(previousFrom), new Date(shiftDay(window.from, -1))).map(countsOn)
			: null;

	const current = dates.map(countsOn);
	const figure = (metric: AiVisitMetric): AiVisitFigure => ({
		value: MEASURES[metric](total(current)),
		before: previous && MEASURES[metric](total(previous)),
		series: dates.map((date, index) => ({ date, value: MEASURES[metric](current[index]) })),
	});
	return {
		dates,
		figures: {
			clicks: figure("clicks"),
			impressions: figure("impressions"),
			clickRate: figure("clickRate"),
			clickShare: figure("clickShare"),
		},
		pages: rows.pages,
		countries: rows.countries,
		devices: rows.devices,
	};
}

export interface AiOverviewSources {
	searchConsole: { on: boolean; connected: boolean };
	/** Whether the server is set up to collect AI Overview answers at all. */
	canTrackAnswers: boolean;
}

/** Until someone picks a side, the page opens on one that has something to show. */
export function defaultAiOverviewSource(sources: AiOverviewSources, tracksAnswers: boolean): SearchProvider {
	const { on, connected } = sources.searchConsole;
	return !(on && connected) && tracksAnswers ? "dataforseo" : "search_console";
}
