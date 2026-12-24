import { IconClock } from "@tabler/icons-react";
import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router";
import { labelForModelFilter } from "@workspace/config/model-filter";
import type { ClientConfig } from "@workspace/config/types";
import type { BrandTrackingState } from "@workspace/lib/brand-state";
import { buttonVariants } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { type ReactNode, useEffect } from "react";
import { ALL_MODELS_VALUE, FilterBar } from "@/components/filter-bar";
import { EmptyState, LoadFailed } from "@/components/kit";
import { CompetitiveLandscape } from "@/components/overview/competitive-landscape";
import { Headline } from "@/components/overview/headline";
import { MeasureRow } from "@/components/overview/measure-row";
import { NextStepsSection } from "@/components/overview/next-steps";
import { TopChanges } from "@/components/overview/top-changes";
import { PageHeader } from "@/components/page-header";
import PromptWizard from "@/components/prompt-wizard";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useDashboardSummary } from "@/hooks/use-dashboard-summary";
import { useListFilters } from "@/hooks/use-list-filters";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { useBrandParams } from "@/hooks/use-route-params";
import { describeTargetSchedule, type TrackedTarget } from "@/lib/model-filter";
import { setPersonProperties } from "@/lib/posthog";
import { pageHead } from "@/lib/route-head";
import { BRAND_ROUTE_ID } from "@/lib/route-subject";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { DashboardSummaryResponse } from "@/server/dashboard";

function formatRelativeTime(dateString: string | null): string {
	if (!dateString) return m.never();

	const date = new Date(dateString);
	const now = new Date();
	const diffMs = now.getTime() - date.getTime();
	const diffMins = Math.floor(diffMs / 60000);
	const diffHours = Math.floor(diffMs / 3600000);
	const diffDays = Math.floor(diffMs / 86400000);

	if (diffMins < 1) return m.just_now();
	if (diffMins < 60) return m.count_m_ago({ count: diffMins });
	if (diffHours < 24) return m.count_h_ago({ count: diffHours });
	if (diffDays < 7) return m.count_d_ago({ count: diffDays });

	return date.toLocaleDateString(getLocale(), { month: "short", day: "numeric" });
}

function formatRunFrequency(hours: number): string {
	const weeks = Math.floor(hours / (7 * 24));
	const days = Math.floor((hours % (7 * 24)) / 24);
	const remainingHours = hours % 24;

	const parts: string[] = [];
	if (weeks > 0) parts.push(m.count_w({ count: weeks }));
	if (days > 0) parts.push(m.count_d({ count: days }));
	if (remainingHours > 0) parts.push(m.count_h({ count: remainingHours }));

	return m.value({ value: parts.length > 0 ? parts.join(" ") : m.count_h({ count: 1 }) });
}

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/")({
	staticData: { crumb: m.overview },
	head: pageHead({ description: m.how_ai_answers_talk }),
	component: DashboardPage,
});

function TrackingStat({ label, value, children }: { label: string; value: string; children: ReactNode }) {
	return (
		<Tooltip>
			<TooltipTrigger className="cursor-help rounded-sm text-left underline decoration-border decoration-dotted underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
				<span className="font-medium text-foreground">{value}</span> {label}
			</TooltipTrigger>
			<TooltipContent className="max-w-xs text-sm">{children}</TooltipContent>
		</Tooltip>
	);
}

/** An intro over a line per tracked platform, or one sentence when there are none. */
function PerTarget({
	targets,
	intro,
	none,
	describe,
}: {
	targets: TrackedTarget[];
	intro: string;
	none: string;
	describe: (target: TrackedTarget) => string;
}) {
	if (targets.length === 0) return none;
	return (
		<>
			<p>{intro}</p>
			<ul className="mt-1 space-y-0.5">
				{targets.map((target) => (
					<li key={target.value}>{describe(target)}</li>
				))}
			</ul>
		</>
	);
}

function TrackingStats({
	summary,
	delayHours,
	trackedTargets,
}: {
	summary?: DashboardSummaryResponse;
	delayHours: number;
	trackedTargets: TrackedTarget[];
}) {
	if (!summary) return <Skeleton className="h-5 w-full max-w-lg" />;
	const { totalPrompts, totalRuns, lastUpdatedAt } = summary;
	return (
		<div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
			<TrackingStat label={m.prompts_tracked()} value={totalPrompts.toLocaleString(getLocale())}>
				<PerTarget
					targets={trackedTargets}
					intro={m.prompts_monitored_evaluated_on()}
					none={m.prompts_monitored_no_platforms()}
					describe={(target) => labelForModelFilter(target.value)}
				/>
			</TrackingStat>
			<TrackingStat label={m.evaluations()} value={totalRuns.toLocaleString(getLocale())}>
				{m.total_number_of_times()}
			</TrackingStat>
			{/* One rate for the brand is a summary, not the truth: a grounded call samples far less often than a
			    scraped one, and self-hosted repeats every sample. */}
			<TrackingStat label={m.run_frequency()} value={formatRunFrequency(delayHours)}>
				<PerTarget
					targets={trackedTargets}
					intro={m.how_often_each_platform()}
					none={m.no_platforms_are_configured()}
					describe={describeTargetSchedule}
				/>
			</TrackingStat>
			<TrackingStat label={m.last_updated()} value={formatRelativeTime(lastUpdatedAt)}>
				{lastUpdatedAt
					? m.the_last_prompts_we({ date: new Date(lastUpdatedAt).toLocaleString(getLocale()) })
					: m.no_evaluations_have_been()}
			</TrackingStat>
		</div>
	);
}

/**
 * Shown until the first evaluation lands. What to do next depends on whether
 * any prompt is configured, and whether any of them are enabled.
 */
function AwaitingFirstEvaluation({ totalPrompts, hasPrompts }: { totalPrompts: number; hasPrompts: boolean }) {
	const params = useBrandParams();
	const waiting = totalPrompts > 0;
	return (
		<PageHeader title={m.overview()} subtitle={m.how_ai_answers_talk()}>
			<EmptyState
				icon={waiting ? IconClock : undefined}
				title={waiting ? m.waiting_for_first_evaluation() : m.no_data_yet()}
				action={
					<Link
						to="/app/org/$org/brand/$brand/settings/prompts"
						params={params}
						className={buttonVariants({ variant: waiting ? "outline" : "default" })}
					>
						{waiting ? m.view_your_prompts() : hasPrompts ? m.edit_prompts() : m.set_up_prompts()}
					</Link>
				}
			>
				<p>{waiting ? m.you_are_ready_to() : hasPrompts ? m.you_have_prompts_configured() : m.set_up_prompts_to()}</p>
				{waiting && (
					<>
						<p className="mt-2">
							{m.prompts_configured_and_enabled()}:{" "}
							<span className="font-medium text-foreground">{totalPrompts.toLocaleString(getLocale())}</span>
						</p>
						<p className="mt-2">{m.refresh_this_page_in()}</p>
					</>
				)}
			</EmptyState>
		</PageHeader>
	);
}

function ResearchBrandData({ brandId, clientConfig }: { brandId: string; clientConfig?: ClientConfig }) {
	const { data: brand } = useBrand();
	return (
		<div className="max-w-2xl space-y-6">
			<div className="space-y-2">
				<h1 className="text-2xl font-bold tracking-tight">{m.set_up_brand_title({ name: brand?.name ?? brandId })}</h1>
				<p className="text-muted-foreground text-balance">{m.we_will_analyze_your()}</p>
			</div>
			<PromptWizard
				onComplete={() => {
					const template = clientConfig?.branding.onboardingRedirectUrlTemplate;
					if (template) window.location.href = template.replace("{brandId}", brandId);
				}}
			/>
		</div>
	);
}

/** Mirrors the brand's active prompt count onto the PostHog person. */
function useReportedPromptCount(totalPrompts: number | undefined) {
	useEffect(() => {
		if (totalPrompts != null) setPersonProperties({ active_prompt_count: totalPrompts });
	}, [totalPrompts]);
}

// A brand that failed to load also lands on the wizard, the safe fallback.
function showsOnboarding(isLoading: boolean, brand: { trackingState: BrandTrackingState } | undefined): boolean {
	if (isLoading) return false;
	return !brand || brand.trackingState === "onboarding";
}

function DashboardPage() {
	const brandId = useBrandId();
	const { data: brand, isLoading: isLoadingBrand } = useBrand();
	const { model, lookback, tags, countries, languages } = useListFilters();
	const modelParam = model === ALL_MODELS_VALUE ? undefined : model;
	const { data: promptsSummary } = usePromptsSummary(brandId, { lookback, model: modelParam });
	const filters = { lookback, model: modelParam, tags, countries, languages };
	const {
		data: summary,
		isLoading: isLoadingSummary,
		error: summaryError,
		refetch,
	} = useDashboardSummary(brand?.id, filters);
	const narrowed = tags.length > 0 || countries.length > 0 || languages.length > 0;
	useReportedPromptCount(narrowed ? undefined : summary?.totalPrompts);
	const context = useRouteContext({ from: BRAND_ROUTE_ID }) as { clientConfig?: ClientConfig };
	const clientConfig = context.clientConfig;
	// The footer reports what this brand actually runs, resolved server-side.
	const trackedTargets = brand?.trackedTargets ?? [];
	const loading = isLoadingBrand || isLoadingSummary;

	if (showsOnboarding(isLoadingBrand, brand)) {
		return <ResearchBrandData brandId={brandId} clientConfig={clientConfig} />;
	}

	// No runs yet (and no filter narrowing them away): nothing to plot, so point at what to do next.
	if (!loading && summary?.totalRuns === 0 && !modelParam && !narrowed) {
		return <AwaitingFirstEvaluation totalPrompts={summary.totalPrompts} hasPrompts={(brand?.promptCount ?? 0) > 0} />;
	}

	return (
		<div className="w-full max-w-[1600px] space-y-5">
			<PageHeader
				title={m.overview()}
				subtitle={m.how_ai_answers_talk()}
				infoContent={<p>{m.each_figure_counts_every()}</p>}
			>
				<FilterBar
					availableTags={promptsSummary?.availableTags ?? []}
					trackedTargets={trackedTargets}
					showSearch={false}
					showModelSelector
				/>
			</PageHeader>
			{summaryError && !summary ? (
				<LoadFailed onRetry={() => refetch()} />
			) : (
				<>
					<Headline summary={summary} narrowed={narrowed || !!modelParam} />
					<MeasureRow summary={summary} loading={loading} />
					<CompetitiveLandscape landscape={summary?.landscape} loading={loading} />
				</>
			)}
			<div className="grid items-start gap-5 lg:grid-cols-2">
				<NextStepsSection />
				<TopChanges filters={filters} brand={brand?.name ?? ""} />
			</div>
			<TrackingStats
				summary={summary}
				delayHours={brand?.delayOverrideHours ?? clientConfig?.defaultDelayHours ?? 24}
				trackedTargets={trackedTargets}
			/>
		</div>
	);
}
