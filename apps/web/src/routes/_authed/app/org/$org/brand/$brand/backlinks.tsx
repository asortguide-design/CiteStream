import { createFileRoute } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { EmptyState, type Figure, FigureRow, Section } from "@/components/kit";
import { AnchorsTable, type BacklinksData, Gaps, LinksTable, SitesTable } from "@/components/search/backlinks-tables";
import { MonthChart } from "@/components/search/month-chart";
import { PastChecks, SearchScreen } from "@/components/search/search-screen";
import { formatNumber } from "@/components/trust/format";
import { useBacklinks } from "@/hooks/use-search-data";
import { useChartColors } from "@/lib/company-colors";
import { pageHead } from "@/lib/route-head";
import { searchView } from "@/lib/search-data";
import { m } from "@/paraglide/messages";
import type { BacklinksPage } from "@/server/search-data";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/backlinks")({
	staticData: { crumb: m.backlinks },
	validateSearch: searchView,
	head: pageHead({ description: m.backlinks_subtitle }),
	component: BacklinksRoute,
});

function figures(data: BacklinksData, isBrand: boolean): Figure[] {
	return [
		{
			label: m.linking_sites(),
			value: formatNumber(data.domains),
			note: data.newDomains === null ? undefined : m.count_new_sites({ count: data.newDomains }),
			marked: isBrand,
		},
		...(data.total === null ? [] : [{ label: m.total_links(), value: formatNumber(data.total) }]),
		...(data.strength === null
			? []
			: [{ label: m.link_strength(), value: data.strength, note: m.out_of_100_from_links() }]),
		{
			label: m.linking_sites_ai_cites(),
			value: formatNumber(data.citedDomains),
			note: m.linking_sites_ai_cites_note(),
		},
	];
}

function Backlinks({ page, data }: { page: BacklinksPage; data: BacklinksData }) {
	const [ink, warm] = useChartColors();
	const { isBrand, name, domain } = page.site;
	if (data.domains === 0) {
		return <EmptyState title={m.couldnt_find_links()}>{m.couldnt_find_links_detail()}</EmptyState>;
	}
	return (
		<>
			<FigureRow figures={figures(data, isBrand)} />
			<div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
				<div className="min-w-0 space-y-5">
					{data.months.length > 0 && (
						<Section title={m.links_gained_lost()} description={m.links_gained_lost_note()}>
							<MonthChart
								data={data.months.map(({ month, gained, lost }) => ({ month, gained, lost }))}
								series={[
									{ key: "gained", label: m.gained(), color: ink },
									{ key: "lost", label: m.lost(), color: warm },
								]}
								label={m.links_gained_lost()}
							/>
						</Section>
					)}
					{isBrand && <Gaps gaps={data.gaps} />}
				</div>
				<PastChecks page={page} />
			</div>
			<Tabs
				key={`${page.provider} ${domain}`}
				defaultValue={data.links.length > 0 ? "links" : "sites"}
				className="gap-3"
			>
				<TabsList>
					<TabsTrigger value="links">{m.links_tab()}</TabsTrigger>
					<TabsTrigger value="sites">{m.sites_tab()}</TabsTrigger>
					<TabsTrigger value="anchors">{m.anchors_tab()}</TabsTrigger>
				</TabsList>
				<div className="min-w-0 overflow-hidden rounded-lg border bg-card">
					<TabsContent value="links">
						<LinksTable links={data.links} isBrand={isBrand} />
					</TabsContent>
					<TabsContent value="sites">
						<SitesTable sites={data.referringDomains} />
					</TabsContent>
					<TabsContent value="anchors">
						<AnchorsTable anchors={data.anchors} names={isBrand ? [name] : []} />
					</TabsContent>
				</div>
			</Tabs>
		</>
	);
}

function BacklinksRoute() {
	const view = Route.useSearch();
	const navigate = Route.useNavigate();
	return (
		<SearchScreen
			kind="backlinks"
			query={useBacklinks(view)}
			view={view}
			onView={(search) => navigate({ search, replace: true })}
		>
			{(page) => page.data && <Backlinks page={page} data={page.data} />}
		</SearchScreen>
	);
}
