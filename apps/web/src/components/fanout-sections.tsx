/**
 * Shared fan-out UI sections, used by the Query Fan-Out page and the prompt
 * details "Web Queries" tab: variation lines with prompt-keyword bolding and
 * run counts, a per-model variations breakdown, and the Query Words section
 * (term cloud + Added/Preserved/Dropped word changes).
 */

import { Switch } from "@workspace/ui/components/switch";
import { useState } from "react";
import { InfoTitle } from "@/components/info-tip";
import { Section } from "@/components/kit";
import { ProgressBarChart } from "@/components/progress-bar-chart";
import { Segmented } from "@/components/segmented";
import { WordCloud } from "@/components/word-cloud";
import {
	type FanoutQueryStat,
	type ModelFanoutStat,
	normTok,
	type TermStat,
	type WordChangeStat,
	type WordChanges,
} from "@/lib/fanout-analysis";
import { getModelDisplayName } from "@/lib/utils";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

/**
 * Engines that ran with web search but contributed no usable queries — they
 * searched with the prompt itself or don't reveal their searches. Purely
 * data-derived (search runs without exposed queries), so it stays correct for
 * any provider/model combination. Renders nothing when every engine exposed
 * queries.
 */
export function UnknownQueriesNote({ byModel }: { byModel: ModelFanoutStat[] }) {
	const hidden = byModel.filter((m) => m.runs > 0 && m.totalQueries === 0);
	if (hidden.length === 0) return null;
	return (
		<div className="text-muted-foreground text-xs">
			{m.engines_queries_unknown({
				engines: hidden.map((m) => getModelDisplayName(m.model)).join(", "),
			})}
		</div>
	);
}

/** Per-model share of one variation's runs, shown inline as "2× ChatGPT". */
export interface VariationModelCount {
	model: string;
	count: number;
}

export function VariationLine({
	variation,
	keywords,
	modelCounts,
}: {
	variation: FanoutQueryStat;
	keywords: Set<string>;
	/** When provided, replaces the plain total with per-model counts. */
	modelCounts?: VariationModelCount[];
}) {
	const seen = new Map<string, number>();
	const segs = variation.query
		.split(/\s+/)
		.filter(Boolean)
		.map((w) => {
			const n = seen.get(w) ?? 0;
			seen.set(w, n + 1);
			return { text: w, bold: keywords.has(normTok(w)), key: `${w}:${n}` };
		});
	return (
		<div className="flex items-baseline justify-between gap-4">
			<div className="min-w-0 text-sm leading-6 break-words">
				{segs.map((s) => (
					<span key={s.key} className={s.bold ? "text-foreground font-semibold" : "text-muted-foreground"}>
						{s.text}{" "}
					</span>
				))}
			</div>
			{modelCounts?.length ? (
				<span
					className="text-muted-foreground shrink-0 text-right text-xs tabular-nums leading-6"
					title={m.times_each_engine_ran()}
				>
					{modelCounts
						.map((mc) => `${mc.count.toLocaleString(getLocale())}× ${getModelDisplayName(mc.model)}`)
						.join(" · ")}
				</span>
			) : (
				<span className="text-muted-foreground shrink-0 text-sm tabular-nums" title={m.times_engines_ran_this()}>
					{variation.count.toLocaleString(getLocale())}×
				</span>
			)}
		</div>
	);
}

export function VariationsList({
	variations,
	keywords,
	totalUnique,
	modelCounts,
}: {
	variations: FanoutQueryStat[];
	keywords: Set<string>;
	/** Full distinct count, when `variations` is a capped slice of it. */
	totalUnique?: number;
	/** query → per-model counts, for the inline "2× ChatGPT" breakdown. */
	modelCounts?: Map<string, VariationModelCount[]>;
}) {
	if (variations.length === 0) {
		return <div className="text-muted-foreground py-4 text-sm">{m.no_web_queries_for()}</div>;
	}
	return (
		<div className="space-y-2">
			{variations.map((v) => (
				<VariationLine key={v.query} variation={v} keywords={keywords} modelCounts={modelCounts?.get(v.query)} />
			))}
			{totalUnique !== undefined && totalUnique > variations.length && (
				<div className="text-muted-foreground text-xs">
					{m.top_variations_shown({
						shown: variations.length,
						totalUnique: totalUnique.toLocaleString(getLocale()),
					})}
				</div>
			)}
		</div>
	);
}

type WordTab = "added" | "preserved" | "dropped";

const WORD_TAB_HELP: Record<WordTab, () => string> = {
	added: m.words_engines_add_that,
	preserved: m.words_engines_keep,
	dropped: m.words_engines_leave_out,
};

const NO_WORDS: Record<WordTab, { all: () => string; withoutStopWords: () => string }> = {
	added: {
		all: m.no_added_words,
		withoutStopWords: m.no_added_words_try,
	},
	preserved: {
		all: m.no_preserved_words,
		withoutStopWords: m.no_preserved_words_try,
	},
	dropped: {
		all: m.no_dropped_words,
		withoutStopWords: m.no_dropped_words_try,
	},
};

export function QueryWordsSection({ terms, wordChanges }: { terms: TermStat[]; wordChanges: WordChanges }) {
	const [tab, setTab] = useState<WordTab>("added");
	const [hideStop, setHideStop] = useState(true);

	const words: WordChangeStat[] = wordChanges[tab];
	const shown = hideStop ? words.filter((w) => !w.isStop) : words;
	const items = shown.slice(0, 18).map((w) => ({
		label: w.word,
		count: w.count,
		suffix: <span className="text-muted-foreground tabular-nums text-xs">{w.sharePct}%</span>,
	}));

	return (
		<div className="space-y-5">
			<Section title={m.query_words()}>
				<WordCloud terms={terms} />
			</Section>

			<Section
				title={<InfoTitle title={m.word_changes()}>{WORD_TAB_HELP[tab]()}</InfoTitle>}
				description={m.how_engines_rewrite_your()}
				actions={
					<>
						<span className="flex items-center gap-2">
							<Switch id="qf-hide-stop" checked={hideStop} onCheckedChange={setHideStop} />
							<label htmlFor="qf-hide-stop" className="cursor-pointer text-sm text-muted-foreground">
								{m.hide_stop_words()}
							</label>
						</span>
						<Segmented
							label={m.word_changes()}
							value={tab}
							onChange={setTab}
							segments={[
								{ value: "added" as const, label: m.added() },
								{ value: "preserved" as const, label: m.preserved() },
								{ value: "dropped" as const, label: m.dropped() },
							]}
						/>
					</>
				}
			>
				{items.length > 0 ? (
					<ProgressBarChart items={items} />
				) : (
					<div className="text-muted-foreground py-6 text-center text-sm">
						{hideStop ? NO_WORDS[tab].withoutStopWords() : NO_WORDS[tab].all()}
					</div>
				)}
			</Section>
		</div>
	);
}
