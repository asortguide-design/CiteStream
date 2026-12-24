/** The DataForSEO side: what Google's AI Overview says for each tracked prompt, and which rivals it names. */
import { IconClock, IconPlugConnected } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import type { ReactNode } from "react";
import { CategoryPill } from "@/components/citations/shared";
import { FilterBar } from "@/components/filter-bar";
import { EmptyState, LoadFailed, Marked, Section } from "@/components/kit";
import { CompetitiveLandscape } from "@/components/overview/competitive-landscape";
import { MeasureRow } from "@/components/overview/measure-row";
import { TopChanges } from "@/components/overview/top-changes";
import { RichMessage } from "@/components/rich-message";
import { SiteIcon } from "@/components/site-icon";
import { formatNumber } from "@/components/trust/format";
import { useAiOverviewSummary } from "@/hooks/use-ai-overviews";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useCitationDomains } from "@/hooks/use-citations";
import type { DashboardFilters } from "@/hooks/use-dashboard-summary";
import { useListFilters } from "@/hooks/use-list-filters";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { useBrandParams } from "@/hooks/use-route-params";
import { AI_OVERVIEW_MODEL } from "@/lib/ai-overviews";
import { overviewHeadline } from "@/lib/overview-headline";
import { m } from "@/paraglide/messages";
import type { AiOverviewSummary } from "@/server/ai-overviews-core";

const SITES_SHOWN = 6;
const LINK = "text-sm font-medium text-primary underline-offset-4 hover:underline";

/** What to paste on the server, both on the website's host and on the worker's. */
const SERVER_SETTINGS = ["SCRAPE_TARGETS", "DATAFORSEO_LOGIN", "DATAFORSEO_PASSWORD"].join(", ");

function NotTracked({ canTrack }: { canTrack: boolean }) {
	const params = useBrandParams();
	if (!canTrack) {
		return (
			<EmptyState icon={IconPlugConnected} title={m.set_up_dataforseo()}>
				<p>{m.set_up_dataforseo_detail({ settings: SERVER_SETTINGS })}</p>
				<p className="mt-2 font-mono text-xs break-all text-foreground">{`${AI_OVERVIEW_MODEL}:dataforseo:online`}</p>
			</EmptyState>
		);
	}
	return (
		<EmptyState
			icon={IconPlugConnected}
			title={m.turn_on_ai_overviews()}
			action={
				<Link to="/app/org/$org/brand/$brand/settings/llms" params={params} className={buttonVariants()}>
					{m.open_llm_settings()}
				</Link>
			}
		>
			{m.turn_on_ai_overviews_detail()}
		</EmptyState>
	);
}

function Headline({ summary }: { summary: AiOverviewSummary }) {
	const params = useBrandParams();
	const { brand, percent, early } = overviewHeadline(summary);
	const tags = { brand: (children: ReactNode) => <Marked>{children}</Marked> };
	return (
		<div>
			<p className="text-[1.375rem] leading-snug font-semibold tracking-tight text-balance sm:text-2xl">
				{percent ? (
					<RichMessage message={m.ai_overview_names_brand} inputs={{ brand, percent: `${percent}%` }} tags={tags} />
				) : (
					<RichMessage message={m.ai_overview_never_names} inputs={{ brand }} tags={tags} />
				)}
			</p>
			<p className="mt-1.5 max-w-[85ch] text-sm text-pretty text-muted-foreground">
				{m.overview_shown_in({
					shown: formatNumber(summary.overviewsShown),
					total: formatNumber(summary.totalRuns),
				})}{" "}
				{early && m.few_searches_so_far()}{" "}
				<Link
					to="/app/org/$org/brand/$brand/responses"
					params={params}
					search={{ model: AI_OVERVIEW_MODEL }}
					className={LINK}
				>
					{m.see_answers()}
				</Link>
			</p>
		</div>
	);
}

function CitedSites({ filters }: { filters: DashboardFilters }) {
	const params = useBrandParams();
	const { data, isError, refetch } = useCitationDomains(useBrandId(), filters, {
		search: "",
		category: "all",
		page: 0,
		pageSize: SITES_SHOWN,
	});
	return (
		<Section
			title={m.sites_google_cites()}
			description={m.sites_google_cites_detail()}
			actions={
				<Link
					to="/app/org/$org/brand/$brand/citations"
					params={params}
					search={(previous) => ({ ...previous, model: AI_OVERVIEW_MODEL })}
					className={LINK}
				>
					{m.see_citations()}
				</Link>
			}
			flush
		>
			{isError && !data ? (
				<div className="px-4 pb-4">
					<LoadFailed onRetry={() => refetch()} />
				</div>
			) : !data ? (
				<Skeleton className="mx-4 mb-4 h-32" />
			) : data.items.length === 0 ? (
				<p className="px-4 pb-4 text-sm text-muted-foreground">{m.no_sites_cited()}</p>
			) : (
				<ul className="divide-y border-t text-sm">
					{data.items.map((site) => (
						<li key={site.domain} className="flex items-center gap-2.5 px-4 py-2">
							<SiteIcon domain={site.domain} size="xs" />
							<span className="min-w-0 flex-1 truncate">{site.domain}</span>
							<CategoryPill category={site.category} />
							<span className="w-10 text-right font-medium tabular-nums">{formatNumber(site.count)}</span>
						</li>
					))}
				</ul>
			)}
		</Section>
	);
}

function Answers() {
	const brandId = useBrandId();
	const { data: brand } = useBrand();
	const { lookback, tags, countries, languages } = useListFilters();
	const scope = { lookback, tags, countries, languages };
	const { data: summary, isPending, isError, refetch } = useAiOverviewSummary(scope);
	const { data: prompts } = usePromptsSummary(brandId, { lookback, model: AI_OVERVIEW_MODEL });
	const filters = { ...scope, model: AI_OVERVIEW_MODEL };
	const narrowed = tags.length > 0 || countries.length > 0 || languages.length > 0;
	return (
		<div className="space-y-5">
			<FilterBar
				availableTags={prompts?.availableTags ?? []}
				trackedTargets={brand?.trackedTargets ?? []}
				showSearch={false}
				showModelSelector={false}
			/>
			{isError && !summary ? (
				<LoadFailed onRetry={() => refetch()} />
			) : summary?.totalRuns === 0 ? (
				<EmptyState icon={IconClock} title={m.no_ai_overview_answers()}>
					{narrowed ? m.no_ai_overview_answers_filtered() : m.no_ai_overview_answers_detail()}
				</EmptyState>
			) : (
				<>
					{summary ? <Headline summary={summary} /> : <Skeleton className="h-14 max-w-3xl" />}
					<MeasureRow summary={summary} loading={isPending} model={AI_OVERVIEW_MODEL} />
					<CompetitiveLandscape landscape={summary?.landscape} loading={isPending} />
					<div className="grid items-start gap-5 lg:grid-cols-2">
						<CitedSites filters={filters} />
						<TopChanges filters={filters} brand={brand?.name ?? ""} />
					</div>
				</>
			)}
		</div>
	);
}

export function AnswersView({ tracked, canTrack }: { tracked: boolean; canTrack: boolean }) {
	return tracked ? <Answers /> : <NotTracked canTrack={canTrack} />;
}
