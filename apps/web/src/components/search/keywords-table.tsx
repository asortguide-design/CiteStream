import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { AddToBoard, type BoardItem } from "@/components/add-to-board";
import { Pill, Section } from "@/components/kit";
import { type ListFilter, ListTools, ShowMore, useList } from "@/components/search/list-tools";
import { formatNumber, pagePath } from "@/components/trust/format";
import type { KeywordRow } from "@/lib/search-data";
import { m } from "@/paraglide/messages";
import type { KeywordsPage } from "@/server/search-data";

const FIRST_PAGE = 10;
const ALMOST = 20;

const place = (row: { position: number }) => Math.round(row.position);
const isAlmost = (row: KeywordRow) => place(row) > FIRST_PAGE && place(row) <= ALMOST;
const isUncited = (row: KeywordRow) => place(row) <= FIRST_PAGE && row.cited === 0;

function filtersFor(page: KeywordsPage, rows: KeywordRow[]): ListFilter<KeywordRow>[] {
	const filters: ListFilter<KeywordRow>[] = [];
	if (!page.site.isBrand && page.data?.hasOwn) {
		filters.push({ key: "miss", label: m.filter_you_miss(), matches: (row) => row.ownPosition === null });
	}
	filters.push({ key: "close", label: m.filter_close(), matches: isAlmost });
	if (page.site.isBrand && rows.some((row) => row.cited !== null)) {
		filters.push({ key: "uncited", label: m.filter_not_cited(), matches: isUncited });
	}
	if (page.data?.movement) {
		filters.push({ key: "down", label: m.filter_moved_down(), matches: (row) => (row.change ?? 0) < 0 });
	}
	return filters;
}

/** The one thing worth doing about a keyword, if there is one. */
function suggestion(row: KeywordRow, page: KeywordsPage): BoardItem | null {
	const { keyword } = row;
	const position = place(row);
	const base = { source: "search" as const, priority: "medium" as const };
	if (!page.site.isBrand) {
		if (!page.data?.hasOwn || row.ownPosition !== null || position > FIRST_PAGE) return null;
		return {
			...base,
			title: m.action_enter_keyword({ keyword }),
			detail: m.action_enter_keyword_detail({ rival: page.site.name, position }),
			category: "creation",
			sourceKey: `keyword-gap:${keyword}`,
		};
	}
	if (isAlmost(row)) {
		return {
			...base,
			title: m.action_push_keyword({ keyword }),
			detail: row.url
				? m.action_push_keyword_detail({ position, page: row.url })
				: m.action_push_keyword_detail_plain({ position }),
			category: "existing-content",
			sourceKey: `keyword-push:${keyword}`,
		};
	}
	if (isUncited(row) && row.url) {
		return {
			...base,
			title: m.action_cite_keyword({ keyword }),
			detail: m.action_cite_keyword_detail({ page: row.url, position }),
			category: "existing-content",
			sourceKey: `keyword-cite:${keyword}`,
		};
	}
	return null;
}

function Movement({ row }: { row: KeywordRow }) {
	if (row.isNew) return <Pill tone="positive">{m.new_entry()}</Pill>;
	if (!row.change) return null;
	const count = Math.abs(row.change);
	return row.change > 0 ? (
		<span className="text-xs text-positive">{m.places_up({ count })}</span>
	) : (
		<span className="text-xs text-negative">{m.places_down({ count })}</span>
	);
}

const figure = (value: number | null) => (value === null ? "-" : formatNumber(value, 0));

export function KeywordsTable({ page }: { page: KeywordsPage & { data: NonNullable<KeywordsPage["data"]> } }) {
	const { rows, total, listed } = page.data;
	const list = useList(rows, filtersFor(page, rows), (row) => row.keyword);
	const has = (key: "volume" | "impressions" | "clicks" | "difficulty" | "cited") =>
		rows.some((row) => row[key] !== null);
	const showOwn = !page.site.isBrand && page.data.hasOwn;
	const number = "text-right tabular-nums";

	return (
		<Section
			title={m.all_keywords()}
			description={
				listed < total
					? m.listed_of_total_keywords({ listed: formatNumber(listed), total: formatNumber(total) })
					: m.every_keyword()
			}
			flush
		>
			<ListTools list={list} total={rows.length} searchLabel={m.search_keywords()} />
			{list.matching.length === 0 ? (
				<p className="border-t px-4 py-6 text-sm text-muted-foreground">{m.no_keywords_match()}</p>
			) : (
				<Table className="border-t">
					<TableHeader>
						<TableRow>
							<TableHead className="pl-4">{m.keyword()}</TableHead>
							<TableHead className="text-right">{m.position()}</TableHead>
							{showOwn && <TableHead className="text-right">{m.your_position()}</TableHead>}
							{has("volume") && <TableHead className="text-right">{m.volume()}</TableHead>}
							{has("impressions") && <TableHead className="text-right">{m.times_shown()}</TableHead>}
							{has("clicks") && <TableHead className="text-right">{m.clicks()}</TableHead>}
							{has("difficulty") && (
								<TableHead className="text-right" title={m.difficulty_note()}>
									{m.difficulty()}
								</TableHead>
							)}
							{has("cited") && <TableHead className="text-right">{m.cited_by_ai_column()}</TableHead>}
							<TableHead className="pr-4">
								<span className="sr-only">{m.action_board()}</span>
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{list.visible.map((row) => {
							const item = suggestion(row, page);
							return (
								<TableRow key={row.keyword}>
									<TableCell className="max-w-80 min-w-44 pl-4 whitespace-normal">
										<span className="font-medium text-pretty">{row.keyword}</span>
										{row.url && (
											<a
												href={row.url}
												target="_blank"
												rel="noopener noreferrer"
												className="block truncate text-xs text-muted-foreground hover:text-foreground hover:underline"
											>
												{pagePath(row.url)}
											</a>
										)}
									</TableCell>
									<TableCell className={number}>
										<span className="flex items-baseline justify-end gap-2">
											<Movement row={row} />
											<span className="font-medium">{place(row)}</span>
										</span>
									</TableCell>
									{showOwn && (
										<TableCell className={number}>
											{row.ownPosition === null ? (
												<span className="text-muted-foreground">{m.not_ranking()}</span>
											) : (
												Math.round(row.ownPosition)
											)}
										</TableCell>
									)}
									{has("volume") && <TableCell className={number}>{figure(row.volume)}</TableCell>}
									{has("impressions") && <TableCell className={number}>{figure(row.impressions)}</TableCell>}
									{has("clicks") && <TableCell className={number}>{figure(row.clicks)}</TableCell>}
									{has("difficulty") && <TableCell className={number}>{figure(row.difficulty)}</TableCell>}
									{has("cited") && <TableCell className={number}>{figure(row.cited)}</TableCell>}
									<TableCell className="pr-4 text-right">{item && <AddToBoard item={item} />}</TableCell>
								</TableRow>
							);
						})}
					</TableBody>
				</Table>
			)}
			<ShowMore list={list} />
		</Section>
	);
}
