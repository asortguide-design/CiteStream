import { IconExternalLink, IconSearch } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@workspace/ui/components/input-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import {
	CategoryPill,
	extractFilenameFromUrl,
	formatUrlForDisplay,
	UnderlineTabs,
} from "@/components/citations/shared";
import type { CitationListControls, CitationUrlItem } from "@/components/citations/types";
import { InfoTitle } from "@/components/info-tip";
import { Pill, Section } from "@/components/kit";
import { ListPagination } from "@/components/list-pagination";
import { RichMessage } from "@/components/rich-message";
import { SiteIcon } from "@/components/site-icon";
import { useBrandParams } from "@/hooks/use-route-params";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

export function TopUrlsCard({
	list,
	sourceTabs,
	pageTypeTabs,
	maxUrls,
	brandName,
	brandShare,
	brandIsCited,
}: {
	list: CitationListControls<CitationUrlItem>;
	sourceTabs: { key: string; label: string }[];
	pageTypeTabs: { key: string; label: string }[];
	maxUrls: number;
	brandName?: string;
	brandShare: number;
	brandIsCited: boolean;
}) {
	const brandParams = useBrandParams();

	return (
		<Section
			title={
				<InfoTitle title={m.top_cited_urls()}>
					<p className="mb-2">{m.the_specific_pages_most()}</p>
					<p>
						<RichMessage
							message={m.competitor_domains_only_tracked}
							tags={{
								competitor: (children) => <strong>{children}</strong>,
								link: (children) => (
									<Link to="/app/org/$org/brand/$brand/settings/competitors" params={brandParams} className="underline">
										{children}
									</Link>
								),
							}}
						/>
					</p>
				</InfoTitle>
			}
			description={
				<>
					{m.individual_pages_cited_by()}
					{brandIsCited && brandName && (
						<>
							{" "}
							<RichMessage
								message={m.brand_name_accounts_for_share}
								inputs={{ brandName, share: brandShare }}
								tags={{ share: (children) => <strong>{children}</strong> }}
							/>
						</>
					)}
				</>
			}
			actions={
				<InputGroup className="h-8 shrink-0 sm:w-48">
					<InputGroupInput
						placeholder={m.search_urls()}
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
				<UnderlineTabs tabs={sourceTabs} activeKey={list.category} onSelect={list.setCategory} />
			)}
			{pageTypeTabs.length > 2 && (
				<div className="flex items-center flex-wrap gap-1.5 mt-3">
					{pageTypeTabs.map((t) => (
						<button
							key={t.key}
							type="button"
							onClick={() => list.setPageType(t.key)}
							className={`px-2 py-0.5 rounded text-xs cursor-pointer transition-colors ${list.pageType === t.key ? "bg-muted text-foreground font-medium" : "text-muted-foreground hover:text-foreground hover:bg-muted/60"}`}
						>
							{t.label}
						</button>
					))}
				</div>
			)}
			<div className={`divide-y divide-border mt-1 transition-opacity ${list.isFetching ? "opacity-60" : ""}`}>
				{list.items.map((citation) => {
					const displayUrl = formatUrlForDisplay(citation.url);
					const domainEndIndex = displayUrl.indexOf("/");
					const domainPart = domainEndIndex > 0 ? displayUrl.substring(0, domainEndIndex) : displayUrl;
					const pathPart = domainEndIndex > 0 ? displayUrl.substring(domainEndIndex) : "";

					return (
						<a
							key={citation.url}
							href={citation.url}
							target="_blank"
							rel="noopener noreferrer"
							className="flex items-start justify-between gap-3 py-3 group"
						>
							<SiteIcon domain={citation.domain} size="md" className="mt-0.5" />
							<div className="min-w-0 flex-1">
								<div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-0.5 sm:flex-nowrap">
									<CategoryPill category={citation.category} />
									{citation.isNew && <Pill tone="positive">{m.new_badge()}</Pill>}
									<span className="min-w-0 basis-full text-sm font-medium truncate group-hover:underline sm:basis-auto">
										{citation.title || extractFilenameFromUrl(citation.url)}
									</span>
								</div>
								<div className="text-xs text-muted-foreground truncate">
									<span className="font-semibold">{domainPart}</span>
									{pathPart && <span>{pathPart}</span>}
								</div>
							</div>
							<div className="flex items-center gap-3 shrink-0 pt-0.5">
								{citation.avgPosition != null && (
									<Tooltip>
										<TooltipTrigger render={<span className="text-xs text-muted-foreground max-sm:hidden" />}>
											{m.average_position({ position: citation.avgPosition.toFixed(1) })}
										</TooltipTrigger>
										<TooltipContent className="text-xs">{m.average_citation_position_lower()}</TooltipContent>
									</Tooltip>
								)}
								<Tooltip>
									<TooltipTrigger
										render={<span className="text-sm font-semibold tabular-nums min-w-[2rem] text-right" />}
									>
										{citation.count.toLocaleString(getLocale())}
									</TooltipTrigger>
									<TooltipContent className="text-xs">{m.total_times_this_url()}</TooltipContent>
								</Tooltip>
								<IconExternalLink className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity max-sm:hidden" />
							</div>
						</a>
					);
				})}
				{list.totalItems === 0 && !list.isFetching && (
					<p className="text-sm text-muted-foreground text-center pt-8 pb-4">{m.no_urls_match_current()}</p>
				)}
			</div>
			<ListPagination page={list.page} pageSize={maxUrls} totalItems={list.totalItems} onPageChange={list.setPage} />
		</Section>
	);
}
