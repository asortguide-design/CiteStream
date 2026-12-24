import { IconSearch } from "@tabler/icons-react";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@workspace/ui/components/input-group";
import { CATEGORY_COLORS, CategoryPill, UnderlineTabs } from "@/components/citations/shared";
import { TrackDomainPopover } from "@/components/citations/track-domain-popover";
import type { CitationData, CitationDomainItem, CitationListControls } from "@/components/citations/types";
import { InfoTitle } from "@/components/info-tip";
import { Section } from "@/components/kit";
import { ListPagination } from "@/components/list-pagination";
import { ProgressBarChart } from "@/components/progress-bar-chart";
import { SiteIcon } from "@/components/site-icon";
import { m } from "@/paraglide/messages";

export function TopDomainsCard({
	list,
	sourceTabs,
	maxDomains,
	brandId,
	brandName,
	competitors,
	onCompetitorAdded,
	onDomainSelect,
}: {
	list: CitationListControls<CitationDomainItem>;
	sourceTabs: { key: string; label: string }[];
	maxDomains: number;
	brandId?: string;
	brandName?: string;
	competitors?: CitationData["competitors"];
	onCompetitorAdded?: () => void;
	onDomainSelect?: (domain: string) => void;
}) {
	return (
		<Section
			title={<InfoTitle title={m.top_cited_domains()}>{m.the_most_frequently_cited()}</InfoTitle>}
			description={m.which_domains_llms_reference()}
			actions={
				<InputGroup className="h-8 shrink-0 sm:w-48">
					<InputGroupInput
						placeholder={m.search_domains()}
						value={list.search}
						onChange={(e) => list.setSearch(e.target.value)}
						className="h-8 text-xs"
					/>
					<InputGroupAddon className="pl-2.5">
						<IconSearch className="size-3.5" />
					</InputGroupAddon>
				</InputGroup>
			}
		>
			{sourceTabs.length > 2 && (
				<div className="mb-3">
					<UnderlineTabs tabs={sourceTabs} activeKey={list.category} onSelect={list.setCategory} />
				</div>
			)}
			{/* The card itself is gated on the UNFILTERED list by the parent;
				    only the rows react to the search/tab filters, so a no-match
				    search shows this message instead of hiding the section (#322). */}
			{list.totalItems > 0 ? (
				<div className={`transition-opacity ${list.isFetching ? "opacity-60" : ""}`}>
					<ProgressBarChart
						items={list.items.map((domain) => ({
							label: domain.domain,
							count: domain.count,
							icon: <SiteIcon domain={domain.domain} size="sm" />,
							category: domain.category || "other",
							suffix: <CategoryPill category={domain.category || "other"} />,
							onClick: onDomainSelect ? () => onDomainSelect(domain.domain) : undefined,
							tooltip: onDomainSelect ? m.see_which_of_its() : undefined,
							action:
								domain.category === "other" && brandId && competitors ? (
									<TrackDomainPopover
										domain={domain.domain}
										brandId={brandId}
										brandName={brandName}
										competitors={competitors}
										onAdded={onCompetitorAdded}
									/>
								) : undefined,
						}))}
						colorMapping={CATEGORY_COLORS}
						percentageMode="max"
					/>
					<ListPagination
						page={list.page}
						pageSize={maxDomains}
						totalItems={list.totalItems}
						onPageChange={list.setPage}
					/>
				</div>
			) : (
				!list.isFetching && (
					<p className="text-sm text-muted-foreground text-center py-4">{m.no_domains_match_current()}</p>
				)
			)}
		</Section>
	);
}
