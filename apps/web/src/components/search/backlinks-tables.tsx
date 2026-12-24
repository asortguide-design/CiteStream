import type { Backlink } from "@workspace/lib/search-data/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { AddToBoard } from "@/components/add-to-board";
import { Marked, Pill, Section, type Tone } from "@/components/kit";
import { type ListFilter, ListTools, ShowMore, useList } from "@/components/search/list-tools";
import { formatNumber, pagePath } from "@/components/trust/format";
import { dateFormatter } from "@/lib/date-formatter";
import { m } from "@/paraglide/messages";
import type { BacklinksPage } from "@/server/search-data";

export type BacklinksData = NonNullable<BacklinksPage["data"]>;

const number = "text-right tabular-nums";
const day = (iso: string | null) =>
	iso
		? dateFormatter({ day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
				new Date(`${iso}T00:00:00Z`),
			)
		: "-";
const figure = (value: number | null) => (value === null ? "-" : formatNumber(value, 0));

const STATES: Record<Backlink["state"], { tone: Tone; label: () => string }> = {
	live: { tone: "neutral", label: m.link_state_live },
	new: { tone: "positive", label: m.link_state_new },
	lost: { tone: "negative", label: m.link_state_lost },
};

const Nothing = ({ children }: { children: string }) => (
	<p className="border-t px-4 py-6 text-sm text-pretty text-muted-foreground">{children}</p>
);

export function Gaps({ gaps }: { gaps: BacklinksData["gaps"] }) {
	return (
		<Section title={m.gaps_title()} description={m.gaps_detail()} flush>
			{gaps === null && <Nothing>{m.gaps_partial()}</Nothing>}
			{gaps?.length === 0 && <Nothing>{m.no_gaps()}</Nothing>}
			{gaps && gaps.length > 0 && (
				<ul className="max-h-80 divide-y overflow-y-auto border-t text-sm">
					{gaps.map(({ domain, citations }) => (
						<li key={domain} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
							<span className="min-w-0">
								<span className="font-medium break-all">{domain}</span>
								<span className="block text-xs text-muted-foreground">{m.ai_cited_count({ count: citations })}</span>
							</span>
							<AddToBoard
								item={{
									title: m.action_get_link({ domain }),
									detail: m.action_get_link_detail({ count: citations }),
									category: "outreach",
									source: "search",
									sourceKey: `link-gap:${domain}`,
								}}
							/>
						</li>
					))}
				</ul>
			)}
		</Section>
	);
}

const LINK_FILTERS = (links: Backlink[]): ListFilter<Backlink>[] =>
	[
		{ key: "new", label: m.filter_new_links(), matches: (link: Backlink) => link.state === "new" },
		{ key: "lost", label: m.filter_lost_links(), matches: (link: Backlink) => link.state === "lost" },
	].filter((filter) => links.some(filter.matches));

export function LinksTable({ links, isBrand }: { links: Backlink[]; isBrand: boolean }) {
	const list = useList(links, LINK_FILTERS(links), (link) =>
		[link.url, link.title, link.anchor, link.target].filter(Boolean).join(" "),
	);
	if (links.length === 0) return <Nothing>{m.links_not_in_file()}</Nothing>;
	const has = (key: "anchor" | "strength" | "firstSeen" | "lastSeen") => links.some((link) => link[key] !== null);
	const seen = has("firstSeen") ? "firstSeen" : "lastSeen";
	return (
		<>
			<div className="pt-3">
				<ListTools list={list} total={links.length} searchLabel={m.search_links()} />
			</div>
			{list.matching.length === 0 ? (
				<Nothing>{m.no_links_match()}</Nothing>
			) : (
				<Table className="border-t">
					<TableHeader>
						<TableRow>
							<TableHead className="pl-4">{m.linking_page()}</TableHead>
							{has("anchor") && <TableHead>{m.anchor_text()}</TableHead>}
							{has("strength") && <TableHead className="text-right">{m.strength()}</TableHead>}
							<TableHead className="text-right">{seen === "firstSeen" ? m.first_seen() : m.last_seen()}</TableHead>
							<TableHead className="pr-4" />
						</TableRow>
					</TableHeader>
					<TableBody>
						{list.visible.map((link) => {
							const state = STATES[link.state];
							return (
								<TableRow key={`${link.state} ${link.url} ${link.target}`}>
									<TableCell className="max-w-96 min-w-56 pl-4">
										<a
											href={link.url}
											target="_blank"
											rel="noopener noreferrer nofollow"
											className="block truncate font-medium hover:underline"
										>
											{link.title ?? pagePath(link.url)}
										</a>
										<span className="block truncate text-xs text-muted-foreground">
											{link.domain}
											{link.target && ` · ${m.links_to_page({ page: pagePath(link.target) })}`}
										</span>
									</TableCell>
									{has("anchor") && (
										<TableCell className="max-w-56 whitespace-normal">
											{link.anchor ?? <span className="text-muted-foreground">{m.no_anchor()}</span>}
										</TableCell>
									)}
									{has("strength") && <TableCell className={number}>{figure(link.strength)}</TableCell>}
									<TableCell className={number}>{day(link[seen])}</TableCell>
									<TableCell className="pr-4 text-right">
										<span className="inline-flex flex-wrap items-center justify-end gap-2">
											{link.dofollow === false && <Pill>{m.nofollow()}</Pill>}
											{link.state !== "live" && <Pill tone={state.tone}>{state.label()}</Pill>}
											{link.state === "lost" && isBrand && (
												<AddToBoard
													item={{
														title: m.action_win_back_link({ domain: link.domain }),
														detail: m.action_win_back_link_detail({ url: link.url }),
														category: "outreach",
														source: "search",
														sourceKey: `link-lost:${link.domain}`,
													}}
												/>
											)}
										</span>
									</TableCell>
								</TableRow>
							);
						})}
					</TableBody>
				</Table>
			)}
			<ShowMore list={list} />
		</>
	);
}

export function SitesTable({ sites }: { sites: BacklinksData["referringDomains"] }) {
	type Site = (typeof sites)[number];
	const filters: ListFilter<Site>[] = [
		{ key: "cited", label: m.cited_by_ai_column(), matches: (site: Site) => site.citations > 0 },
		{ key: "new", label: m.filter_new_links(), matches: (site: Site) => site.isNew },
	].filter((filter) => sites.some(filter.matches));
	const list = useList(sites, filters, (site) => site.domain);
	const hasStrength = sites.some((site) => site.strength !== null);
	const hasSeen = sites.some((site) => site.firstSeen !== null);
	return (
		<>
			<div className="pt-3">
				<ListTools list={list} total={sites.length} searchLabel={m.search_links()} />
			</div>
			{list.matching.length === 0 ? (
				<Nothing>{m.no_links_match()}</Nothing>
			) : (
				<Table className="border-t">
					<TableHeader>
						<TableRow>
							<TableHead className="pl-4">{m.which_site()}</TableHead>
							<TableHead className="text-right">{m.links_count()}</TableHead>
							{hasStrength && <TableHead className="text-right">{m.strength()}</TableHead>}
							<TableHead className="text-right">{m.cited_by_ai_column()}</TableHead>
							{hasSeen && <TableHead className="pr-4 text-right">{m.first_seen()}</TableHead>}
						</TableRow>
					</TableHeader>
					<TableBody>
						{list.visible.map((site) => (
							<TableRow key={site.domain}>
								<TableCell className="pl-4 font-medium break-all whitespace-normal">
									{site.domain} {site.isNew && <Pill tone="positive">{m.link_state_new()}</Pill>}
								</TableCell>
								<TableCell className={number}>{figure(site.links)}</TableCell>
								{hasStrength && <TableCell className={number}>{figure(site.strength)}</TableCell>}
								<TableCell className={number}>{figure(site.citations)}</TableCell>
								{hasSeen && <TableCell className={`pr-4 ${number}`}>{day(site.firstSeen)}</TableCell>}
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
			<ShowMore list={list} />
		</>
	);
}

export function AnchorsTable({ anchors, names }: { anchors: BacklinksData["anchors"]; names: string[] }) {
	const list = useList(anchors, [], (anchor) => anchor.text);
	if (anchors.length === 0) return <Nothing>{m.anchors_not_in_file()}</Nothing>;
	const isName = (text: string) => names.some((name) => text.toLowerCase() === name.toLowerCase());
	return (
		<>
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead className="pl-4">{m.anchor_text()}</TableHead>
						<TableHead className="text-right">{m.links_count()}</TableHead>
						<TableHead className="pr-4 text-right">{m.sites_count()}</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{list.visible.map((anchor) => (
						<TableRow key={anchor.text}>
							<TableCell className="max-w-96 pl-4 font-medium whitespace-normal">
								{!anchor.text && <span className="font-normal text-muted-foreground">{m.no_anchor()}</span>}
								{isName(anchor.text) ? <Marked>{anchor.text}</Marked> : anchor.text}
							</TableCell>
							<TableCell className={number}>{figure(anchor.links)}</TableCell>
							<TableCell className={`pr-4 ${number}`}>{figure(anchor.domains)}</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
			<ShowMore list={list} />
		</>
	);
}
