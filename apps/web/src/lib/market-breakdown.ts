import { type Market, marketId, resolveMarket } from "@workspace/config/markets";
import { MIN_ANSWERS } from "@workspace/lib/compare-shares";
import { groupBy, variantGroupOf } from "@/lib/prompt-variants";
import type { PerPromptDailyCompetitorRow, PerPromptRunStats } from "@/lib/rollup-read";
import { averagePosition, sentimentSummary, sumAssessments } from "@/lib/sentiment";

/** Two markets answer a question differently once the brand's mention rates are this far apart. */
const DIFFERENT = 0.2;

export interface MarketPrompt {
	id: string;
	value: string;
	parentId: string | null;
	country: string | null;
	language: string | null;
	city: string | null;
}

/** A country and language, narrowed to one city when the questions name one. */
export interface Place extends Market {
	city: string | null;
}

export interface CompanyRate {
	name: string;
	visibility: number;
}

interface Figures {
	answers: number;
	visibility: number | null;
	/** Most mentioned first. */
	rivals: CompanyRate[];
}

export interface MarketRow extends Figures, Place {
	key: string;
	prompts: number;
	position: number | null;
	/** 0 to 1, as `sentimentSummary` scores it. */
	sentiment: number | null;
}

export interface QuestionCell extends Figures {
	market: string;
	promptId: string;
	value: string;
}

export interface MarketQuestion {
	id: string;
	/** The wording the group was started from. */
	value: string;
	cells: QuestionCell[];
	/** From the lowest mention rate to the highest, over markets with enough answers; null with fewer than two. */
	spread: number | null;
	differs: boolean;
}

export interface MarketBreakdown {
	markets: MarketRow[];
	/** Questions asked in more than one market, widest spread first. */
	questions: MarketQuestion[];
}

export interface MarketInput {
	brand: Market;
	prompts: MarketPrompt[];
	stats: PerPromptRunStats[];
	competitors: PerPromptDailyCompetitorRow[];
}

/** Cities typed in another case are the same city. */
const placeId = ({ city, ...market }: Place) => `${marketId(market)}${city ? `/${city.toLowerCase()}` : ""}`;

type Counts = Map<string, number>;

function figures(ids: string[], stats: Map<string, PerPromptRunStats>, named: Map<string, Counts>): Figures {
	let answers = 0;
	let mentioned = 0;
	const rivals: Counts = new Map();
	for (const id of ids) {
		answers += stats.get(id)?.runs ?? 0;
		mentioned += stats.get(id)?.brand_mentioned_runs ?? 0;
		for (const [name, runs] of named.get(id) ?? []) rivals.set(name, (rivals.get(name) ?? 0) + runs);
	}
	return {
		answers,
		visibility: answers > 0 ? mentioned / answers : null,
		rivals: [...rivals]
			.map(([name, runs]) => ({ name, visibility: answers > 0 ? runs / answers : 0 }))
			.sort((a, b) => b.visibility - a.visibility || a.name.localeCompare(b.name)),
	};
}

export function buildMarkets({ brand, prompts, stats, competitors }: MarketInput): MarketBreakdown {
	const byId = new Map(stats.map((row) => [row.prompt_id, row]));
	const named = new Map<string, Counts>();
	for (const row of competitors) {
		const counts = named.get(row.prompt_id) ?? new Map<string, number>();
		named.set(row.prompt_id, counts);
		counts.set(row.competitor, (counts.get(row.competitor) ?? 0) + row.runs);
	}
	const marketOf = (prompt: MarketPrompt): Place => ({ ...resolveMarket(prompt, brand), city: prompt.city });

	const markets = [...groupBy(prompts, (prompt) => placeId(marketOf(prompt)))].map(([key, members]): MarketRow => {
		const sums = sumAssessments(members.flatMap((prompt) => byId.get(prompt.id) ?? []));
		return {
			...marketOf(members[0]),
			key,
			prompts: members.length,
			...figures(
				members.map((prompt) => prompt.id),
				byId,
				named,
			),
			position: averagePosition(sums.position_sum, sums.positioned_runs),
			sentiment: sentimentSummary(sums).score,
		};
	});
	const home = marketId(brand);
	markets.sort(
		(a, b) => Number(b.key === home) - Number(a.key === home) || b.answers - a.answers || a.key.localeCompare(b.key),
	);

	const order = new Map(markets.map((market, index) => [market.key, index]));
	const questions = [...groupBy(prompts, variantGroupOf)].flatMap(([id, members]): MarketQuestion[] => {
		const cells = [...groupBy(members, (prompt) => placeId(marketOf(prompt)))]
			.map(([market, asked]): QuestionCell => {
				const lead = asked.find((prompt) => prompt.parentId === null) ?? asked[0];
				return {
					market,
					promptId: lead.id,
					value: lead.value,
					...figures(
						asked.map((prompt) => prompt.id),
						byId,
						named,
					),
				};
			})
			.sort((a, b) => (order.get(a.market) ?? 0) - (order.get(b.market) ?? 0));
		if (cells.length < 2) return [];
		const rates = cells.flatMap((cell) =>
			cell.answers >= MIN_ANSWERS && cell.visibility !== null ? cell.visibility : [],
		);
		const spread = rates.length > 1 ? Math.max(...rates) - Math.min(...rates) : null;
		const value = members.find((prompt) => prompt.parentId === null)?.value ?? cells[0].value;
		return [{ id, value, cells, spread, differs: spread !== null && spread >= DIFFERENT }];
	});
	questions.sort((a, b) => (b.spread ?? -1) - (a.spread ?? -1) || a.value.localeCompare(b.value));

	return { markets, questions };
}
