import { Skeleton } from "@workspace/ui/components/skeleton";
import { AnswersView } from "@/components/ai-overviews/answers-view";
import { VisitsView } from "@/components/ai-overviews/visits-view";
import { LoadFailed } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { Segmented } from "@/components/segmented";
import { useAiOverviewSources } from "@/hooks/use-ai-overviews";
import { useBrand } from "@/hooks/use-brands";
import { AI_OVERVIEW_MODEL, defaultAiOverviewSource } from "@/lib/ai-overviews";
import type { SearchProvider } from "@/lib/search-data";
import { m } from "@/paraglide/messages";

/** `source` is the side picked in the address bar; without one the page opens on a side that has figures. */
export function AiOverviewsScreen({
	source,
	onSource,
}: {
	source?: SearchProvider;
	onSource: (source: SearchProvider) => void;
}) {
	const { data: brand, isLoading: loadingBrand } = useBrand();
	const { data: sources, isError, refetch } = useAiOverviewSources();
	const tracksAnswers = brand?.trackedTargets.some((target) => target.model === AI_OVERVIEW_MODEL) ?? false;
	const ready = sources && !loadingBrand;
	const shown = source ?? (ready ? defaultAiOverviewSource(sources, tracksAnswers) : "search_console");

	return (
		<div className="w-full max-w-[1600px]">
			<PageHeader
				title={m.google_ai_overviews()}
				subtitle={shown === "dataforseo" ? m.ai_overviews_answers_subtitle() : m.ai_overviews_visits_subtitle()}
				actions={
					ready && (
						<Segmented<SearchProvider>
							label={m.which_source()}
							value={shown}
							onChange={onSource}
							segments={[
								{ value: "search_console", label: m.source_search_console() },
								{ value: "dataforseo", label: m.source_dataforseo() },
							]}
						/>
					)
				}
			>
				{isError && !sources ? (
					<LoadFailed onRetry={() => refetch()} />
				) : !ready ? (
					<Skeleton className="h-96" aria-busy="true" />
				) : shown === "dataforseo" ? (
					<AnswersView tracked={tracksAnswers} canTrack={sources.canTrackAnswers} />
				) : (
					<VisitsView connection={sources.searchConsole} />
				)}
			</PageHeader>
		</div>
	);
}
