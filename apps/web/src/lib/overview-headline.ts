import type { Landscape } from "@/lib/landscape";
import type { PerPromptDailyCompetitorRow, PerPromptRunStats } from "@/lib/rollup-read";

/** Fewer answers than this can't carry a headline without a caveat. */
export const EARLY_ANSWERS = 30;
const MIN_QUESTION_ANSWERS = 5;

export interface RivalAhead {
	name: string;
	questions: number;
}

/**
 * The rival named in more answers than the brand on the most questions. Questions with only a few
 * answers don't count, and a tie goes to the rival named more often overall.
 */
export function rivalAhead(
	stats: readonly PerPromptRunStats[],
	competitors: readonly PerPromptDailyCompetitorRow[],
): RivalAhead | null {
	const brandRuns = new Map(
		stats.filter((row) => row.runs >= MIN_QUESTION_ANSWERS).map((row) => [row.prompt_id, row.brand_mentioned_runs]),
	);
	const mentions = new Map<string, Map<string, number>>();
	for (const row of competitors) {
		if (!brandRuns.has(row.prompt_id)) continue;
		const prompts = mentions.get(row.competitor) ?? new Map<string, number>();
		mentions.set(row.competitor, prompts);
		prompts.set(row.prompt_id, (prompts.get(row.prompt_id) ?? 0) + row.runs);
	}
	const ranked = [...mentions].map(([name, prompts]) => ({
		name,
		questions: [...prompts].filter(([id, runs]) => runs > (brandRuns.get(id) ?? 0)).length,
		total: [...prompts.values()].reduce((sum, runs) => sum + runs, 0),
	}));
	ranked.sort((a, b) => b.questions - a.questions || b.total - a.total || a.name.localeCompare(b.name));
	const top = ranked[0];
	return top && top.questions > 0 ? { name: top.name, questions: top.questions } : null;
}

export interface OverviewHeadline {
	brand: string;
	/** Whole percent; null when nothing was answered. */
	percent: number | null;
	trend: "up" | "down" | "level" | null;
	/** Whole points moved, unsigned. */
	points: number;
	/** From the period's first day to its last, which is what the change is measured across. */
	days: number;
	/** Set when there are too few answers to lean on. */
	early: boolean;
	rival: RivalAhead | null;
	/** False when no competitor is tracked, so there is nobody to be ahead of. */
	hasRivals: boolean;
}

export function overviewHeadline(summary: {
	totalRuns: number;
	cards: { visibility: { value: number | null; change: number | null } };
	landscape: Landscape;
	rivalAhead: RivalAhead | null;
}): OverviewHeadline {
	const { value, change } = summary.cards.visibility;
	const [brand, ...rivals] = summary.landscape.companies;
	const moved = change === null ? 0 : Math.round(change * 100);
	return {
		brand: brand.name,
		percent: value === null || summary.totalRuns === 0 ? null : Math.round(value * 100),
		trend: change === null ? null : moved > 0 ? "up" : moved < 0 ? "down" : "level",
		points: Math.abs(moved),
		days: Math.max(1, summary.landscape.dates.length - 1),
		early: summary.totalRuns < EARLY_ANSWERS,
		rival: summary.rivalAhead,
		hasRivals: rivals.length > 0,
	};
}
