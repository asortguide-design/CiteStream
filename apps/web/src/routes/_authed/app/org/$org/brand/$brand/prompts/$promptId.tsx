import { createFileRoute, Link } from "@tanstack/react-router";
import type { Market } from "@workspace/config/markets";
import { Badge } from "@workspace/ui/components/badge";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { useCallback, useEffect, useMemo, useState } from "react";
import { type CitationData, CitationsDisplay } from "@/components/citations-display";
import {
	QueryWordsSection,
	UnknownQueriesNote,
	type VariationModelCount,
	VariationsList,
} from "@/components/fanout-sections";
import { InfoTitle } from "@/components/info-tip";
import { EmptyState, LoadFailed, Pill, Section } from "@/components/kit";
import { ListPagination } from "@/components/list-pagination";
import { LookbackSelector, useLookbackPeriod } from "@/components/lookback-selector";
import { PageHeader } from "@/components/page-header";
import { ProgressBarChart } from "@/components/progress-bar-chart";
import { type PromptVariant, PromptVariantsMenu } from "@/components/prompt-variants";
import { ResponseCard, ResponseCardSkeletons } from "@/components/response-card";
import { RichMessage } from "@/components/rich-message";
import { SentimentFilterCard } from "@/components/sentiment-filter";
import { SiteIcon } from "@/components/site-icon";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { joinTags, splitTags } from "@/hooks/use-list-filters";
import { usePromptRunsOnly } from "@/hooks/use-prompt-runs-only";
import { usePromptStats } from "@/hooks/use-prompt-stats";
import { useQueryFanout } from "@/hooks/use-query-fanout";
import { useBrandParams } from "@/hooks/use-route-params";
import { useRunSources } from "@/hooks/use-run-sources";
import { type SentimentSearch, useSentimentSearch, validateSentimentSearch } from "@/hooks/use-sentiment-search";
import { useSiteIcons } from "@/hooks/use-site-icons";
import { promptKeywords } from "@/lib/fanout-analysis";
import { PROMPT_DETAIL_TABS, type PromptDetailTab } from "@/lib/prompt-detail-tabs";
import { pageHead } from "@/lib/route-head";
import type { SentimentFilterCounts } from "@/lib/sentiment";
import { skeletonRows } from "@/lib/skeleton-rows";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import { getPromptMetadataFn } from "@/server/prompts";

type PromptMetadata = {
	id: string;
	brandId: string;
	value: string;
	enabled: boolean;
	tags: string[];
	systemTags: string[];
	nextRunAt?: string | null;
	market: Market;
	variants: PromptVariant[];
};

type PromptRunsData = ReturnType<typeof usePromptRunsOnly>["data"];
type PromptRun = NonNullable<PromptRunsData>["runs"][number];

const RUNS_PER_PAGE = 15;

function runsPage(data: PromptRunsData) {
	const total = Number(data?.total ?? 0);
	return { runs: data?.runs ?? [], total, totalPages: Math.ceil(total / RUNS_PER_PAGE) || 1 };
}

const TABS: { key: PromptDetailTab; label: string }[] = [
	{
		key: "mentions",
		get label() {
			return m.mentions();
		},
	},
	{
		key: "web-queries",
		get label() {
			return m.web_queries();
		},
	},
	{
		key: "citations",
		get label() {
			return m.citations();
		},
	},
	{
		key: "responses",
		get label() {
			return m.llm_responses();
		},
	},
];

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/prompts/$promptId")({
	staticData: { crumb: m.prompt_history },
	// `tab` is part of the route's search schema so links can target a specific
	// tab (e.g. View Details → web-queries). Absent means the default tab.
	validateSearch: (
		search: Record<string, unknown>,
	): { tab?: PromptDetailTab; variants?: string } & SentimentSearch => ({
		tab: PROMPT_DETAIL_TABS.includes(search.tab as PromptDetailTab) ? (search.tab as PromptDetailTab) : undefined,
		variants: typeof search.variants === "string" && search.variants ? search.variants : undefined,
		...validateSentimentSearch(search),
	}),
	head: pageHead({
		title: m.prompt_details,
		description: m.detailed_analysis_of_tracked,
	}),
	component: PromptHistoryPage,
});

function usePromptMetadata(brandId: string, promptId: string) {
	const [promptMeta, setPromptMeta] = useState<PromptMetadata | null>(null);
	const [isMetaLoading, setIsMetaLoading] = useState(true);
	const [metaFailed, setMetaFailed] = useState(false);

	const loadMeta = useCallback(() => {
		if (!brandId || !promptId) return;
		setIsMetaLoading(true);
		setMetaFailed(false);
		getPromptMetadataFn({ data: { brandId, promptId } })
			.then((data) => {
				if (data) setPromptMeta(data);
			})
			.catch(() => setMetaFailed(true))
			.finally(() => setIsMetaLoading(false));
	}, [brandId, promptId]);

	useEffect(loadMeta, [loadMeta]);

	return { promptMeta, isMetaLoading, metaFailed, loadMeta };
}

/** The reload of each request that failed. */
const retriesFor = (requests: [failed: unknown, retry: () => unknown][]) =>
	requests.filter(([failed]) => failed).map(([, retry]) => retry);

/** Stands in for the page when the prompt or its figures cannot be shown. */
function PromptUnavailable({ title, onRetry }: { title: string; onRetry?: () => void }) {
	return (
		<PageHeader title={title || m.prompt_details()} subtitle="" actions={onRetry && <LookbackSelector />}>
			{onRetry ? <LoadFailed onRetry={onRetry} /> : <EmptyState title={m.no_prompt_data_found()} />}
		</PageHeader>
	);
}

function PromptHeader({
	promptMeta,
	isMetaLoading,
	title,
	selectedVariants,
	onVariantsChange,
	onLookbackChange,
}: {
	promptMeta: PromptMetadata | null;
	isMetaLoading: boolean;
	title: string;
	selectedVariants: readonly string[];
	onVariantsChange: (selected: string[]) => void;
	onLookbackChange: () => void;
}) {
	const brandParams = useBrandParams();
	const systemTags = promptMeta?.systemTags || [];
	const userTags = promptMeta?.tags || [];
	const hasTags = systemTags.length > 0 || userTags.length > 0;

	return (
		<div className="pb-6 space-y-3">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="flex-1 min-w-0">
					{isMetaLoading ? (
						<Skeleton className="h-8 w-[28rem] max-w-full" />
					) : (
						<h1 className="text-2xl leading-tight font-bold tracking-tight break-words">{title}</h1>
					)}
				</div>
				<div className="flex shrink-0 flex-wrap items-center gap-1.5">
					{promptMeta && (
						<PromptVariantsMenu
							variants={promptMeta.variants}
							selected={selectedVariants}
							onChange={onVariantsChange}
						/>
					)}
					<LookbackSelector onLookbackChange={onLookbackChange} />
				</div>
			</div>

			{isMetaLoading ? (
				<div className="flex items-center gap-3">
					<Skeleton className="h-5 w-14" />
					<Skeleton className="h-5 w-40" />
				</div>
			) : (
				<div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
					<Pill tone={promptMeta?.enabled ? "positive" : "neutral"}>
						{promptMeta?.enabled ? m.active() : m.disabled()}
					</Pill>

					{promptMeta?.nextRunAt && (
						<span className="text-muted-foreground">
							<RichMessage
								message={m.next_run_date}
								inputs={{
									date: new Date(promptMeta.nextRunAt).toLocaleString(getLocale(), {
										month: "short",
										day: "numeric",
										hour: "numeric",
										minute: "2-digit",
									}),
								}}
								tags={{ date: (children) => <span className="text-foreground tabular-nums">{children}</span> }}
							/>
						</span>
					)}

					{hasTags && (
						<div className="flex items-center gap-1.5">
							<span className="text-muted-foreground">{m.tags_label()}</span>
							{systemTags.map((tag) => (
								<Badge key={`sys-${tag}`} variant="secondary" className="text-xs capitalize font-normal">
									{tag}
								</Badge>
							))}
							{userTags.map((tag) => (
								<Badge key={`usr-${tag}`} variant="outline" className="text-xs capitalize font-normal">
									{tag}
								</Badge>
							))}
						</div>
					)}

					<Link
						to="/app/org/$org/brand/$brand/settings/prompts"
						params={brandParams}
						className="text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2 decoration-muted-foreground/40 hover:decoration-foreground/40"
					>
						{m.edit_prompts()}
					</Link>
				</div>
			)}
		</div>
	);
}

function useVariantSelection(promptMeta: PromptMetadata | null, onChange: () => void) {
	const navigate = Route.useNavigate();
	const variantsParam = Route.useSearch({ select: (s) => s.variants });
	const group = promptMeta?.variants;
	const selectedVariants = useMemo(() => {
		const all = (group ?? []).map((variant) => variant.id);
		const picked = splitTags(variantsParam);
		const chosen = all.filter((id) => picked.includes(id));
		return chosen.length > 0 ? chosen : all;
	}, [group, variantsParam]);
	const isSubset = group !== undefined && selectedVariants.length < group.length;
	const only = selectedVariants.length === 1 ? group?.find((variant) => variant.id === selectedVariants[0]) : undefined;

	const setSelectedVariants = (next: string[]) => {
		onChange();
		navigate({
			search: (prev) => ({ ...prev, variants: next.length === group?.length ? undefined : joinTags(next) }),
			replace: true,
			resetScroll: false,
		});
	};
	const promptOf = (id: string) => group?.find((variant) => variant.id === id)?.value;

	return {
		selectedVariants,
		variantsFilter: isSubset ? selectedVariants : undefined,
		title: (only ?? group?.[0] ?? promptMeta)?.value ?? "",
		setSelectedVariants,
		promptOf: selectedVariants.length > 1 ? promptOf : undefined,
	};
}

function PromptHistoryPage() {
	const { promptId } = Route.useParams();
	const brandId = useBrandId();

	const lookback = useLookbackPeriod();

	const activeTab = Route.useSearch({ select: (s) => s.tab ?? "mentions" });
	const navigate = Route.useNavigate();
	const setActiveTab = useCallback(
		(tab: PromptDetailTab) =>
			navigate({
				search: (prev) => ({ ...prev, tab: tab === "mentions" ? undefined : tab }),
				replace: true,
				resetScroll: false,
			}),
		[navigate],
	);
	const [visitedTabs, setVisitedTabs] = useState<Set<PromptDetailTab>>(() => new Set([activeTab]));
	const [currentPage, setCurrentPage] = useState(1);
	const sentimentSearch = useSentimentSearch(() => setCurrentPage(1));
	const { promptMeta, isMetaLoading, metaFailed, loadMeta } = usePromptMetadata(brandId, promptId);

	const { data: brand } = useBrand(brandId);
	const { domainFor } = useSiteIcons(brandId);

	const { selectedVariants, variantsFilter, title, setSelectedVariants, promptOf } = useVariantSelection(
		promptMeta,
		() => setCurrentPage(1),
	);

	// Web Queries fetches its own data (useQueryFanout) — stats only back Mentions/Citations.
	const shouldFetchStats = visitedTabs.has("mentions") || visitedTabs.has("citations");
	const {
		data: promptStats,
		isLoading: isStatsLoading,
		error: statsError,
		refetch: refetchStats,
	} = usePromptStats(shouldFetchStats ? promptId : "", { lookback, variants: variantsFilter });
	const aggregations = promptStats?.aggregations;

	const shouldFetchRuns = visitedTabs.has("responses");
	const {
		data: runsData,
		isLoading: isRunsLoading,
		error: runsError,
		refetch: refetchRuns,
	} = usePromptRunsOnly(shouldFetchRuns ? promptId : "", {
		page: currentPage,
		limit: RUNS_PER_PAGE,
		lookback,
		sentiment: sentimentSearch.sentiment,
		sort: sentimentSearch.sort,
		variants: variantsFilter,
	});

	const { runs, total: totalRunCount, totalPages } = runsPage(runsData);

	const handleTabChange = useCallback(
		(tab: PromptDetailTab) => {
			setActiveTab(tab);
			setVisitedTabs((prev) => {
				if (prev.has(tab)) return prev;
				return new Set([...prev, tab]);
			});
		},
		[setActiveTab],
	);

	const handleLookbackChange = useCallback(() => {
		setCurrentPage(1);
	}, []);

	const handlePageChange = (newPage: number) => setCurrentPage(Math.min(Math.max(newPage, 1), totalPages));

	const { mentionStats = [], citationStats, totalRuns } = aggregations ?? {};

	const retries = retriesFor([
		[metaFailed, loadMeta],
		[statsError, refetchStats],
		[runsError, refetchRuns],
	]);
	if (retries.length > 0) {
		return (
			<PromptUnavailable
				title={title}
				onRetry={() => {
					for (const retry of retries) void retry();
				}}
			/>
		);
	}

	if (!isMetaLoading && !promptMeta) return <PromptUnavailable title={title} />;
	const brandName = brand?.name;

	return (
		<div className="space-y-0">
			<PromptHeader
				promptMeta={promptMeta}
				isMetaLoading={isMetaLoading}
				title={title}
				selectedVariants={selectedVariants}
				onVariantsChange={setSelectedVariants}
				onLookbackChange={handleLookbackChange}
			/>

			<PromptTabs activeTab={activeTab} onChange={handleTabChange} totalRuns={totalRuns} />

			<div className="pt-6 space-y-6">
				{activeTab === "mentions" && (
					<MentionsTab
						isLoading={isStatsLoading}
						mentionStats={mentionStats}
						totalRuns={totalRuns ?? 0}
						brandName={brandName}
						domainFor={domainFor}
					/>
				)}

				{activeTab === "web-queries" &&
					(promptMeta ? (
						<WebQueriesTab brandId={brandId} promptIds={selectedVariants} promptValue={title} lookback={lookback} />
					) : (
						<TabLoadingSkeleton lines={6} />
					))}

				{activeTab === "citations" && (
					<CitationsTab
						isLoading={isStatsLoading}
						citationStats={citationStats}
						brandId={brandId}
						brandName={brandName}
					/>
				)}

				{activeTab === "responses" && (
					<ResponsesTab
						runs={runs}
						totalRuns={totalRunCount}
						sentimentFilterCounts={runsData?.sentimentFilterCounts}
						sentimentSearch={sentimentSearch}
						isLoading={isRunsLoading}
						currentPage={currentPage}
						onPageChange={handlePageChange}
						brandName={brandName}
						domainFor={domainFor}
						promptOf={promptOf}
					/>
				)}
			</div>
		</div>
	);
}

function PromptTabs({
	activeTab,
	onChange,
	totalRuns,
}: {
	activeTab: PromptDetailTab;
	onChange: (tab: PromptDetailTab) => void;
	totalRuns: number | undefined;
}) {
	return (
		<div className="border-b border-border">
			<div className="flex items-end justify-between">
				<nav className="-mb-px flex gap-6 overflow-x-auto" aria-label={m.tabs()}>
					{TABS.map(({ key, label }) => (
						<button
							key={key}
							type="button"
							aria-current={activeTab === key ? "page" : undefined}
							onClick={() => onChange(key)}
							className={`cursor-pointer whitespace-nowrap pb-3 text-sm font-medium transition-colors border-b-2 ${
								activeTab === key
									? "border-primary text-foreground"
									: "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
							}`}
						>
							{label}
						</button>
					))}
				</nav>
				{totalRuns != null && (
					<span className="pb-3 text-sm whitespace-nowrap text-muted-foreground max-sm:hidden">
						{m.total_runs_in_period({ totalRuns: totalRuns.toLocaleString(getLocale()) })}
					</span>
				)}
			</div>
		</div>
	);
}

function TabLoadingSkeleton({ lines = 3 }: { lines?: number }) {
	return (
		<div className="space-y-4 rounded-lg border p-4">
			{skeletonRows(lines).map((row) => (
				<Skeleton key={row} className="h-8 w-full" />
			))}
		</div>
	);
}

function MentionsTab({
	isLoading,
	mentionStats,
	totalRuns,
	brandName,
	domainFor,
}: {
	isLoading: boolean;
	mentionStats: { name: string; count: number }[];
	totalRuns: number;
	brandName?: string;
	domainFor: (name: string) => string | undefined;
}) {
	const brandParams = useBrandParams();

	if (isLoading) return <TabLoadingSkeleton lines={5} />;

	if (mentionStats.length === 0) {
		return <EmptyState title={m.no_mention_data_available()} />;
	}

	const brandMentionPct = Math.round(
		((mentionStats.find((s) => s.name === brandName)?.count || 0) / (totalRuns || 1)) * 100,
	);

	return (
		<Section
			title={
				<InfoTitle title={m.mentions()}>
					<p>
						<RichMessage
							message={m.only_competitors_from_your}
							tags={{
								link: (children) => (
									<Link to="/app/org/$org/brand/$brand/settings/competitors" params={brandParams} className="underline">
										{children}
									</Link>
								),
							}}
						/>
					</p>
					<p className="mt-2">{m.if_competitor_isnt_showing()}</p>
				</InfoTitle>
			}
			description={
				<RichMessage
					message={m.brand_name_was_mentioned_in}
					inputs={{
						brandName: brandName ?? "",
						percent: brandMentionPct,
						totalRuns: totalRuns.toLocaleString(getLocale()),
					}}
					tags={{ percent: (children) => <strong>{children}</strong> }}
				/>
			}
		>
			<ProgressBarChart
				items={mentionStats.map((stat) => ({
					label: stat.name,
					count: stat.count,
					icon: <SiteIcon domain={domainFor(stat.name)} size="md" />,
				}))}
				customTotal={totalRuns || 1}
				highlightLabel={brandName}
			/>
		</Section>
	);
}

function WebQueriesTab({
	brandId,
	promptIds,
	promptValue,
	lookback,
}: {
	brandId: string;
	promptIds: string[];
	promptValue: string;
	lookback: ReturnType<typeof useLookbackPeriod>;
}) {
	// Same pipeline as the Query Fan-Out page, scoped to these prompts — echo and
	// "unavailable" sentinels filtered, and (unlike the brand-wide page) every
	// variation returned.
	const { data, isLoading, error, refetch } = useQueryFanout(brandId, { lookback, promptIds });

	// query → per-model counts, for the inline "2× ChatGPT" breakdown. byModel
	// lists are uncapped in single-prompt mode, so every variation resolves.
	const modelCounts = useMemo(() => {
		const map = new Map<string, VariationModelCount[]>();
		for (const m of data?.byModel ?? []) {
			for (const q of m.topQueries) {
				const entry = map.get(q.query);
				if (entry) entry.push({ model: m.model, count: q.count });
				else map.set(q.query, [{ model: m.model, count: q.count }]);
			}
		}
		for (const counts of map.values()) counts.sort((a, b) => b.count - a.count);
		return map;
	}, [data]);

	if (isLoading && !data) return <TabLoadingSkeleton lines={6} />;
	if (error && !data) {
		return <LoadFailed onRetry={() => refetch()} />;
	}
	if (!data || data.totalQueries === 0) {
		return <EmptyState title={m.no_web_query_data()} />;
	}

	return (
		<Tabs defaultValue="fanout" className="gap-4">
			<TabsList>
				<TabsTrigger value="fanout">{m.prompt_fan_out()}</TabsTrigger>
				<TabsTrigger value="words">{m.query_words()}</TabsTrigger>
			</TabsList>
			<TabsContent value="fanout">
				<Section
					title={<InfoTitle title={m.prompt_fan_out()}>{m.every_distinct_search_engines()}</InfoTitle>}
					description={m.distinct_searches({ uniqueQueries: data.uniqueQueries.toLocaleString(getLocale()) })}
				>
					<div className="mb-3 space-y-1 empty:hidden">
						<UnknownQueriesNote byModel={data.byModel} />
					</div>
					<VariationsList
						variations={data.topQueries}
						keywords={promptKeywords(promptValue)}
						totalUnique={data.uniqueQueries}
						modelCounts={modelCounts}
					/>
				</Section>
			</TabsContent>
			<TabsContent value="words">
				<QueryWordsSection terms={data.terms} wordChanges={data.wordChanges} />
			</TabsContent>
		</Tabs>
	);
}

function CitationsTab({
	isLoading,
	citationStats,
	brandId,
	brandName,
}: {
	isLoading: boolean;
	citationStats: CitationData | undefined;
	brandId: string;
	brandName?: string;
}) {
	if (isLoading) return <TabLoadingSkeleton lines={6} />;

	if (!citationStats || citationStats.totalCitations === 0) {
		return <EmptyState title={m.no_citation_data_available()} />;
	}

	return (
		<CitationsDisplay
			citationData={citationStats}
			brandId={brandId}
			brandName={brandName}
			showStats={true}
			maxDomains={10}
			maxUrls={50}
		/>
	);
}

function ResponsesTab({
	runs,
	totalRuns,
	sentimentFilterCounts,
	sentimentSearch,
	isLoading,
	currentPage,
	onPageChange,
	brandName,
	domainFor,
	promptOf,
}: {
	runs: PromptRun[];
	totalRuns: number;
	sentimentFilterCounts?: SentimentFilterCounts;
	sentimentSearch: ReturnType<typeof useSentimentSearch>;
	isLoading: boolean;
	currentPage: number;
	onPageChange: (page: number) => void;
	brandName?: string;
	domainFor: (name: string) => string | undefined;
	promptOf?: (promptId: string) => string | undefined;
}) {
	const { data: sources } = useRunSources(
		useBrandId(),
		runs.map((run) => run.id),
	);
	if (isLoading && runs.length === 0 && !sentimentFilterCounts) return <ResponseCardSkeletons count={3} />;

	if (!sentimentFilterCounts || sentimentFilterCounts.all === 0) {
		return <EmptyState title={m.no_prompt_runs_found()} />;
	}

	return (
		<div className="space-y-4">
			<h2 className="text-base font-semibold">{m.individual_prompt_runs()}</h2>

			<SentimentFilterCard
				counts={sentimentFilterCounts}
				value={sentimentSearch.sentiment}
				onChange={sentimentSearch.setSentiment}
				sort={sentimentSearch.sort}
				onSortChange={sentimentSearch.setSort}
			/>

			{runs.length === 0 && <EmptyState title={m.no_runs_match_this()} />}

			{runs.map((run) => (
				<ResponseCard
					key={run.id}
					run={run}
					text={run.textContent}
					prompt={promptOf?.(run.promptId)}
					brandName={brandName}
					domainFor={domainFor}
					sources={sources?.[run.id]}
				/>
			))}

			<ListPagination
				page={currentPage - 1}
				pageSize={RUNS_PER_PAGE}
				totalItems={totalRuns}
				onPageChange={(p) => onPageChange(p + 1)}
			/>
		</div>
	);
}
