/**
 * "Who do the AI engines mention instead of you?" A leaderboard of competitor
 * mention rates next to the brand's own, with how all mentions split between
 * them, and share of voice over time.
 */
import { createFileRoute } from "@tanstack/react-router";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { TooltipProvider } from "@workspace/ui/components/tooltip";
import { ColHead } from "@/components/col-head";
import { CompanyTrendChart } from "@/components/company-trend-chart";
import { ALL_MODELS_VALUE, FilterBar } from "@/components/filter-bar";
import { EmptyState, LoadFailed, Marked, Section } from "@/components/kit";
import { FilterSection, PageHeader } from "@/components/page-header";
import { ShareBar } from "@/components/share-bar";
import { SiteIcon } from "@/components/site-icon";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useListFilters } from "@/hooks/use-list-filters";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { useCompetitiveLandscape, useShareOfVoice } from "@/hooks/use-share-of-voice";
import { useSiteIcons } from "@/hooks/use-site-icons";
import { OTHERS_COLOR, useCompanyColors } from "@/lib/company-colors";
import { chartedCompanies, type Landscape } from "@/lib/landscape";
import { METRIC_META } from "@/lib/overview-metrics";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { ShareOfVoiceEntry } from "@/server/analysis";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/share-of-voice")({
	staticData: { crumb: m.share_of_voice },
	head: pageHead({ description: m.see_how_often_ai }),
	component: ShareOfVoicePage,
});

const formatPct = (share: number) => `${Math.round(share * 100)}%`;

const TIPS = {
	mentions: m.number_of_runs_in,
	share: m.this_brands_share_of,
	prompts: m.number_of_distinct_prompts,
};

function ShareTrend({
	landscape,
	failed,
	colors,
}: {
	landscape?: Landscape;
	failed: boolean;
	colors: Map<string, string>;
}) {
	if (!landscape) {
		return failed ? (
			<p className="py-8 text-sm text-muted-foreground">{m.couldnt_load_trends_right()}</p>
		) : (
			<Skeleton className="h-[250px] w-full" />
		);
	}
	return (
		<CompanyTrendChart
			dates={landscape.dates}
			companies={chartedCompanies(landscape, "share").map((c) => ({
				name: c.name,
				isBrand: c.isBrand,
				color: colors.get(c.name) ?? OTHERS_COLOR,
				values: c.series.share,
			}))}
			format={METRIC_META.share.format}
			height={240}
		/>
	);
}

function Leaderboard({
	entries,
	colors,
	domainFor,
}: {
	entries: ShareOfVoiceEntry[];
	colors: Map<string, string>;
	domainFor: (name: string) => string | undefined;
}) {
	const maxMentions = entries.reduce((max, entry) => Math.max(max, entry.mentions), 0);
	return (
		<Section title={m.share_of_voice_leaderboard()} flush>
			<div className="border-t">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead className="w-10 pl-4">#</TableHead>
							<TableHead>{m.brand()}</TableHead>
							<TableHead className="w-[38%] max-sm:w-24">
								<ColHead label={m.share()} tip={TIPS.share()} />
							</TableHead>
							<TableHead className="text-right max-sm:hidden">
								<ColHead label={m.mentions()} tip={TIPS.mentions()} right />
							</TableHead>
							<TableHead className="pr-4 text-right max-sm:hidden">
								<ColHead label={m.prompts()} tip={TIPS.prompts()} right />
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{entries.map((e, i) => (
							<TableRow key={e.name} className={e.isBrand ? "bg-muted/60 hover:bg-muted/60" : undefined}>
								<TableCell className="pl-4 text-muted-foreground tabular-nums">{i + 1}</TableCell>
								<TableCell className="font-medium">
									<span className="flex items-center gap-2">
										<SiteIcon domain={domainFor(e.name)} size="sm" />
										{/* Capped on phones so the share bars keep their room. */}
										<span className="truncate max-sm:max-w-28">
											{e.isBrand ? <Marked className="font-semibold">{e.name}</Marked> : e.name}
										</span>
										{e.isBrand && <span className="text-xs text-muted-foreground">{m.you()}</span>}
									</span>
								</TableCell>
								<TableCell>
									<div className="flex items-center gap-3">
										<span className="w-10 shrink-0 text-right font-semibold tabular-nums">{formatPct(e.share)}</span>
										<div className="h-1.5 w-full overflow-hidden rounded-full bg-muted max-sm:hidden">
											<div
												className="h-full rounded-full"
												style={{
													width: `${maxMentions > 0 ? (e.mentions / maxMentions) * 100 : 0}%`,
													backgroundColor: colors.get(e.name) ?? OTHERS_COLOR,
												}}
											/>
										</div>
									</div>
								</TableCell>
								<TableCell className="text-right max-sm:hidden">{e.mentions.toLocaleString(getLocale())}</TableCell>
								<TableCell className="pr-4 text-right tabular-nums text-muted-foreground max-sm:hidden">
									{e.prompts}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
		</Section>
	);
}

function ShareOfVoicePage() {
	const brandId = useBrandId();
	const { model, lookback, tags, countries, languages } = useListFilters();

	const { data: brand } = useBrand(brandId);
	const { domainFor } = useSiteIcons(brandId);
	const trackedTargets = brand?.trackedTargets ?? [];
	const modelParam = model === ALL_MODELS_VALUE ? undefined : model;

	const { data: promptsSummary } = usePromptsSummary(brandId, { lookback, model: modelParam });
	const availableTags = promptsSummary?.availableTags ?? [];

	const { data, isLoading, error, refetch } = useShareOfVoice(brandId, {
		lookback,
		model: modelParam,
		tags,
		countries,
		languages,
	});
	const { data: landscape, error: landscapeError } = useCompetitiveLandscape(brandId, {
		lookback,
		model: modelParam,
		tags,
		countries,
		languages,
	});
	const colors = useCompanyColors(landscape, data?.entries);

	const infoContent = (
		<>
			<p className="mb-2">{m.share_of_voice_is_how()}</p>
			<p>{m.competitors_are_ones_you()}</p>
		</>
	);

	let content: React.ReactNode;
	if (isLoading && !data) {
		content = (
			<div className="space-y-5">
				<Skeleton className="h-32 w-full" />
				<Skeleton className="h-72 w-full" />
			</div>
		);
	} else if (error && !data) {
		content = <LoadFailed onRetry={() => refetch()} />;
	} else if (!data || data.totalRuns === 0 || data.entries.length === 0) {
		content = <EmptyState title={m.no_data_yet()}>{m.no_mention_data_yet()}</EmptyState>;
	} else {
		content = (
			<TooltipProvider delay={150}>
				<Section title={m.who_gets_mentions()} description={m.who_gets_mentions_detail()}>
					<ShareBar entries={data.entries} colors={colors} />
				</Section>
				<Section title={m.share_of_voice_trends()}>
					<ShareTrend landscape={landscape} failed={!!landscapeError} colors={colors} />
				</Section>
				<Leaderboard entries={data.entries} colors={colors} domainFor={domainFor} />
			</TooltipProvider>
		);
	}

	return (
		<PageHeader title={m.share_of_voice()} subtitle={m.how_often_ai_engines()} infoContent={infoContent}>
			<FilterSection>
				<FilterBar availableTags={availableTags} trackedTargets={trackedTargets} showSearch={false} showModelSelector />
			</FilterSection>
			<div className="space-y-5">{content}</div>
		</PageHeader>
	);
}
