import { createFileRoute } from "@tanstack/react-router";
import { EmptyState, type Figure, FigureRow, Section } from "@/components/kit";
import { KeywordsTable } from "@/components/search/keywords-table";
import { MonthChart } from "@/components/search/month-chart";
import { PastChecks, SearchScreen } from "@/components/search/search-screen";
import { formatNumber } from "@/components/trust/format";
import { useKeywords } from "@/hooks/use-search-data";
import { useChartColors } from "@/lib/company-colors";
import { pageHead } from "@/lib/route-head";
import { searchView } from "@/lib/search-data";
import { m } from "@/paraglide/messages";
import type { KeywordsPage } from "@/server/search-data";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/keywords")({
	staticData: { crumb: m.keywords },
	validateSearch: searchView,
	head: pageHead({ description: m.keywords_subtitle }),
	component: KeywordsRoute,
});

type Data = NonNullable<KeywordsPage["data"]>;

function visitsFigure(data: Data, source: KeywordsPage["source"]): Figure[] {
	if (data.clicks !== null) {
		return [
			{
				label: m.google_clicks(),
				value: formatNumber(data.clicks),
				note: source === "search_console" ? m.clicks_note_console() : m.clicks_note(),
			},
		];
	}
	if (data.visits === null) return [];
	return [{ label: m.google_visits(), value: formatNumber(data.visits, 0), note: m.estimated_each_month() }];
}

function movementFigure({ movement }: Data): Figure {
	const label = m.since_check_before();
	if (!movement) return { label, value: "-", note: m.compared_next_time() };
	const { up, down, entered, left } = movement;
	return {
		label,
		value: m.count_up_count_down({ up, down }),
		note: entered !== null && left !== null ? m.count_new_count_gone({ entered, left }) : undefined,
	};
}

function Keywords({ page, data }: { page: KeywordsPage; data: Data }) {
	const [ink] = useChartColors();
	if (data.total === 0) {
		return <EmptyState title={m.couldnt_find_rankings()}>{m.couldnt_find_rankings_detail()}</EmptyState>;
	}
	return (
		<>
			<FigureRow
				figures={[
					{
						label: m.on_first_page(),
						value: formatNumber(data.topTen),
						note: m.count_in_top_three({ count: data.topThree }),
						marked: page.site.isBrand,
					},
					{
						label: page.site.isBrand ? m.ranked_keywords() : m.ranked_keywords_rival(),
						value: formatNumber(data.total),
					},
					...visitsFigure(data, page.source),
					movementFigure(data),
				]}
			/>
			<div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
				<Section title={m.keyword_trend()} description={m.keyword_trend_note()}>
					{data.history.length > 1 ? (
						<MonthChart
							data={data.history.map(({ month, topTen }) => ({ month, topTen }))}
							series={[{ key: "topTen", label: m.keywords_on_first_page(), color: ink }]}
							label={m.keyword_trend()}
						/>
					) : (
						<p className="text-sm text-pretty text-muted-foreground">{m.compared_next_time()}</p>
					)}
				</Section>
				<PastChecks page={page} />
			</div>
			<KeywordsTable key={`${page.provider} ${page.site.domain}`} page={{ ...page, data }} />
		</>
	);
}

function KeywordsRoute() {
	const view = Route.useSearch();
	const navigate = Route.useNavigate();
	return (
		<SearchScreen
			kind="keywords"
			query={useKeywords(view)}
			view={view}
			onView={(search) => navigate({ search, replace: true })}
		>
			{(page) => page.data && <Keywords page={page} data={page.data} />}
		</SearchScreen>
	);
}
