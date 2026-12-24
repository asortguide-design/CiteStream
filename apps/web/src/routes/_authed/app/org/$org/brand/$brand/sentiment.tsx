import { IconArrowDown, IconArrowUp } from "@tabler/icons-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { getModelMeta } from "@workspace/config/models";
import { ModelIcon } from "@workspace/ui/brand/model-icon";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { TooltipProvider } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { useMemo, useState } from "react";
import { BrandPromptLink } from "@/components/brand-prompt-link";
import { CompanyTrendChart } from "@/components/company-trend-chart";
import { ALL_MODELS_VALUE, FilterBar } from "@/components/filter-bar";
import { InfoTitle } from "@/components/info-tip";
import { EmptyState, LoadFailed, Marked, Section } from "@/components/kit";
import { ModelGrid } from "@/components/overview/competitive-landscape";
import { FilterSection, PageHeader } from "@/components/page-header";
import { InlineMarkdown } from "@/components/response-markdown";
import { Segmented } from "@/components/segmented";
import { SentimentBar } from "@/components/sentiment-filter";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrandSentiment } from "@/hooks/use-brand-sentiment";
import { useBrand } from "@/hooks/use-brands";
import { useListFilters } from "@/hooks/use-list-filters";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { useBrandParams } from "@/hooks/use-route-params";
import { useCompetitiveLandscape } from "@/hooks/use-share-of-voice";
import { OTHERS_COLOR, useCompanyColors } from "@/lib/company-colors";
import { brandOf, chartedCompanies, type Landscape } from "@/lib/landscape";
import { METRIC_META } from "@/lib/overview-metrics";
import { pageHead } from "@/lib/route-head";
import { SENTIMENT_STYLES, SENTIMENTS, sentimentTotal } from "@/lib/sentiment";
import { formatPercent } from "@/lib/utils";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { PromptSentiment, SentimentQuote } from "@/server/analytics-core";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/sentiment")({
	staticData: { crumb: m.sentiment },
	head: pageHead({ description: m.see_how_ai_answers }),
	component: SentimentPage,
});

/** The score, how the answers behind it split, and how both compare over time. */
function SentimentOverview({ landscape, colors }: { landscape: Landscape; colors: Map<string, string> }) {
	const brand = brandOf(landscape);
	const answers = sentimentTotal(brand.sentiments);
	return (
		<div className="grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
			<Section title={<InfoTitle title={m.sentiment()}>{m.how_ai_answers_that()}</InfoTitle>}>
				<p className="text-4xl font-semibold tracking-tight">
					<Marked>
						{brand.totals.sentiment === null ? "—" : METRIC_META.sentiment.format(brand.totals.sentiment)}
					</Marked>
					<span className="ml-2 text-sm font-normal tracking-normal text-muted-foreground">{m.out_of_100()}</span>
				</p>
				<SentimentBar counts={brand.sentiments} className="mt-5" />
				<ul className="mt-3 divide-y text-sm">
					{SENTIMENTS.map((sentiment) => (
						<li key={sentiment} className="flex items-center gap-2 py-1.5">
							<span className="size-2.5 rounded-full" style={{ background: SENTIMENT_STYLES[sentiment].color }} />
							{SENTIMENT_STYLES[sentiment].label}
							<span className="ml-auto text-muted-foreground tabular-nums">
								{answers > 0 ? formatPercent(brand.sentiments[sentiment], answers) : "—"}
							</span>
						</li>
					))}
				</ul>
			</Section>
			<Section title={<InfoTitle title={m.sentiment_trends()}>{m.your_sentiment_score_each()}</InfoTitle>}>
				<CompanyTrendChart
					dates={landscape.dates}
					companies={chartedCompanies(landscape, "sentiment").map((c) => ({
						name: c.name,
						isBrand: c.isBrand,
						color: colors.get(c.name) ?? OTHERS_COLOR,
						values: c.series.sentiment,
					}))}
					format={METRIC_META.sentiment.format}
					height={240}
				/>
			</Section>
		</div>
	);
}

const QUOTE_SIDES = {
	praise: { label: m.praise, none: m.no_positive_answers_in },
	mixed: { label: m.mixed, none: m.no_mixed_answers_in },
	criticism: { label: m.criticism, none: m.no_negative_answers_in },
} as const;

type QuoteSide = keyof typeof QUOTE_SIDES;

function Quotes({ quotesBySide }: { quotesBySide: Record<QuoteSide, SentimentQuote[]> }) {
	const [side, setSide] = useState<QuoteSide>("praise");
	const quotes = quotesBySide[side];
	return (
		<Section
			title={<InfoTitle title={m.what_ai_says_about()}>{m.the_passages_from_this()}</InfoTitle>}
			actions={
				<Segmented
					label={m.sentiment()}
					value={side}
					onChange={setSide}
					segments={(Object.keys(QUOTE_SIDES) as QuoteSide[]).map((value) => ({
						value,
						label: QUOTE_SIDES[value].label(),
					}))}
				/>
			}
			flush
		>
			{quotes.length === 0 ? (
				<p className="px-4 pb-4 text-sm text-muted-foreground">{QUOTE_SIDES[side].none()}</p>
			) : (
				<div className="divide-y border-t">
					{quotes.map((quote) => (
						<QuoteRow key={quote.runId} quote={quote} />
					))}
				</div>
			)}
		</Section>
	);
}

function QuoteRow({ quote }: { quote: SentimentQuote }) {
	const { label, iconId } = getModelMeta(quote.model);
	return (
		<figure className="flex gap-3 px-4 py-3">
			<span className="mt-0.5 shrink-0" title={label}>
				<ModelIcon iconId={iconId} className="size-4.5" />
			</span>
			<div className="min-w-0 space-y-1">
				<blockquote className="line-clamp-3 text-sm leading-relaxed [&_a]:underline [&_a]:underline-offset-2 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_strong]:font-semibold">
					<InlineMarkdown>{quote.passage}</InlineMarkdown>
				</blockquote>
				<figcaption className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
					<span className={cn("shrink-0 font-medium", SENTIMENT_STYLES[quote.sentiment].text)}>
						{SENTIMENT_STYLES[quote.sentiment].label}
					</span>
					<span>·</span>
					<BrandPromptLink
						promptId={quote.promptId}
						search={{ tab: "responses", sentiment: quote.sentiment }}
						className="truncate hover:text-foreground hover:underline"
					>
						{quote.prompt || m.untitled_prompt()}
					</BrandPromptLink>
					<span>·</span>
					<span className="shrink-0">{new Date(quote.createdAt).toLocaleDateString(getLocale())}</span>
				</figcaption>
			</div>
		</figure>
	);
}

type PromptSortKey = "mentions" | "score" | "positive" | "negative";

interface PromptSort {
	key: PromptSortKey;
	desc: boolean;
}

const PROMPT_SORT_VALUE: Record<PromptSortKey, (p: PromptSentiment) => number> = {
	mentions: (p) => sentimentTotal(p.sentiment),
	score: (p) => p.sentiment.score ?? 0,
	positive: (p) => p.sentiment.positive,
	negative: (p) => p.sentiment.negative,
};

function SortableHead({
	className,
	sortKey,
	label,
	sort,
	onSort,
}: {
	className?: string;
	sortKey: PromptSortKey;
	label: string;
	sort: PromptSort;
	onSort: (key: PromptSortKey) => void;
}) {
	const active = sort.key === sortKey;
	const Arrow = sort.desc ? IconArrowDown : IconArrowUp;
	return (
		<TableHead
			className={cn("text-right last:pr-4", className)}
			aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}
		>
			<button
				type="button"
				onClick={() => onSort(sortKey)}
				className={cn(
					"inline-flex cursor-pointer items-center gap-1 hover:text-foreground",
					active ? "text-foreground" : "text-muted-foreground",
				)}
			>
				{/* The arrow's space is held when inactive so headers don't shift as the sort moves. */}
				<Arrow className={cn("size-3.5", !active && "invisible")} />
				{label}
			</button>
		</TableHead>
	);
}

/** Links a sentiment's count to the prompt's answers with that sentiment. */
function SentimentAnswersLink({ prompt, sentiment }: { prompt: PromptSentiment; sentiment: "positive" | "negative" }) {
	const params = useBrandParams();
	const count = prompt.sentiment[sentiment];
	if (count === 0) return <span className="text-muted-foreground">—</span>;
	return (
		<Link
			to="/app/org/$org/brand/$brand/responses"
			params={params}
			search={(prev) => ({ ...prev, prompts: prompt.promptId, sentiment })}
			className={cn("whitespace-nowrap hover:underline", SENTIMENT_STYLES[sentiment].text)}
		>
			{m.count_answers({ count })}
		</Link>
	);
}

function PromptTable({ prompts }: { prompts: PromptSentiment[] }) {
	const [sort, setSort] = useState<PromptSort>({ key: "score", desc: true });
	const onSort = (key: PromptSortKey) =>
		setSort((prev) => (prev.key === key ? { key, desc: !prev.desc } : { key, desc: true }));
	const rows = useMemo(() => {
		const value = PROMPT_SORT_VALUE[sort.key];
		const dir = sort.desc ? -1 : 1;
		// Ties fall back to mentions, most first, so better-evidenced prompts lead.
		return [...prompts].sort(
			(a, b) => dir * (value(a) - value(b)) || PROMPT_SORT_VALUE.mentions(b) - PROMPT_SORT_VALUE.mentions(a),
		);
	}, [prompts, sort]);
	return (
		<Section title={<InfoTitle title={m.sentiment_by_prompt()}>{m.every_answer_in_period()}</InfoTitle>} flush>
			{prompts.length === 0 ? (
				<p className="px-4 pb-4 text-sm text-muted-foreground">{m.no_prompt_mentions_you()}</p>
			) : (
				<div className="border-t">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead className="w-[40%] pl-4">{m.prompt()}</TableHead>
								<TableHead className="w-[24%] max-sm:min-w-16">{m.sentiment()}</TableHead>
								<SortableHead
									className="max-sm:hidden"
									sortKey="mentions"
									label={m.mentions()}
									sort={sort}
									onSort={onSort}
								/>
								<SortableHead sortKey="score" label={m.score()} sort={sort} onSort={onSort} />
								<SortableHead
									className="max-sm:hidden"
									sortKey="positive"
									label={m.positive()}
									sort={sort}
									onSort={onSort}
								/>
								<SortableHead
									className="max-sm:hidden"
									sortKey="negative"
									label={m.negative()}
									sort={sort}
									onSort={onSort}
								/>
							</TableRow>
						</TableHeader>
						<TableBody>
							{rows.map((p) => (
								<TableRow key={p.promptId}>
									<TableCell className="pl-4 whitespace-normal">
										<BrandPromptLink
											promptId={p.promptId}
											search={{ tab: "responses" }}
											className="font-medium hover:underline"
										>
											{p.value || m.untitled_prompt()}
										</BrandPromptLink>
										{p.tags.length > 0 && <div className="text-xs text-muted-foreground">{p.tags.join(" · ")}</div>}
									</TableCell>
									<TableCell>
										<SentimentBar counts={p.sentiment} className="h-1.5" />
									</TableCell>
									<TableCell className="text-right tabular-nums text-muted-foreground max-sm:hidden">
										{sentimentTotal(p.sentiment).toLocaleString(getLocale())}
									</TableCell>
									<TableCell className="text-right font-medium tabular-nums">
										{p.sentiment.score === null ? "—" : METRIC_META.sentiment.format(p.sentiment.score)}
									</TableCell>
									<TableCell className="text-right tabular-nums max-sm:hidden">
										<SentimentAnswersLink prompt={p} sentiment="positive" />
									</TableCell>
									<TableCell className="pr-4 text-right tabular-nums max-sm:hidden">
										<SentimentAnswersLink prompt={p} sentiment="negative" />
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}
		</Section>
	);
}

function SentimentPage() {
	const brandId = useBrandId();
	const { model, lookback, tags, countries, languages } = useListFilters();
	const { data: brand } = useBrand(brandId);
	const modelParam = model === ALL_MODELS_VALUE ? undefined : model;
	const { data: promptsSummary } = usePromptsSummary(brandId, { lookback, model: modelParam });
	const filters = { lookback, model: modelParam, tags, countries, languages };
	const { data, isLoading, error, refetch } = useBrandSentiment(brandId, filters);
	const {
		data: landscape,
		error: landscapeError,
		refetch: refetchLandscape,
	} = useCompetitiveLandscape(brandId, filters);
	const colors = useCompanyColors(landscape);

	const infoContent = (
		<div className="space-y-2">
			<p>{m.when_ai_answer_mentions()}</p>
			<p>{m.the_score_turns_those()}</p>
			<p>{m.answers_that_dont_mention()}</p>
		</div>
	);

	let content: React.ReactNode;
	if ((error && !data) || (landscapeError && !landscape)) {
		content = (
			<LoadFailed
				onRetry={() => {
					void refetch();
					void refetchLandscape();
				}}
			/>
		);
	} else if ((isLoading && !data) || !landscape) {
		content = <Skeleton className="h-[320px] w-full" />;
	} else if (!data || brandOf(landscape).totals.sentiment === null) {
		content = <EmptyState title={m.no_data_yet()}>{m.no_answers_mention_you()}</EmptyState>;
	} else {
		content = (
			<TooltipProvider delay={150}>
				<div className="space-y-5">
					<SentimentOverview landscape={landscape} colors={colors} />
					<Quotes quotesBySide={data} />
					<PromptTable prompts={data.prompts} />
					<Section
						title={<InfoTitle title={m.sentiment_by_model()}>{m.each_companys_sentiment_score()}</InfoTitle>}
						flush
					>
						{/* A long field of competitors scrolls in place rather than stretching the page. */}
						<div className="max-h-[560px] overflow-auto border-t">
							<ModelGrid landscape={landscape} metric="sentiment" />
						</div>
					</Section>
				</div>
			</TooltipProvider>
		);
	}

	return (
		<PageHeader title={m.sentiment()} subtitle={m.how_ai_answers_describe()} infoContent={infoContent}>
			<FilterSection>
				<FilterBar
					availableTags={promptsSummary?.availableTags ?? []}
					trackedTargets={brand?.trackedTargets ?? []}
					showSearch={false}
					showModelSelector
				/>
			</FilterSection>
			{content}
		</PageHeader>
	);
}
