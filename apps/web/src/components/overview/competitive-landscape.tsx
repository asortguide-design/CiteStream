import { IconArrowDown, IconArrowUp } from "@tabler/icons-react";
import { getModelMeta } from "@workspace/config/models";
import { ModelIcon } from "@workspace/ui/brand/model-icon";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useRef, useState } from "react";
import { CompanyTrendChart } from "@/components/company-trend-chart";
import { InfoTitle } from "@/components/info-tip";
import { Marked, Section } from "@/components/kit";
import { Segmented } from "@/components/segmented";
import { SiteIcon } from "@/components/site-icon";
import { OTHERS_COLOR, useCompanyColors } from "@/lib/company-colors";
import {
	CHARTED_COMPETITORS,
	chartedCompanies,
	LANDSCAPE_METRICS,
	type Landscape,
	type LandscapeCompany,
	type LandscapeMetric,
	lowerIsBetter,
	sortByMetric,
} from "@/lib/landscape";
import { METRIC_META } from "@/lib/overview-metrics";
import { m } from "@/paraglide/messages";

/** The measure row defines each measure for the brand alone; here it applies to every company. */
const MEASURE_INFO: Record<LandscapeMetric, () => string> = {
	visibility: m.visibility_is_share_of,
	share: m.share_of_voice_is_each,
	sentiment: m.sentiment_is_how_ai,
	position: m.position_is_where_each,
};

/** One scale per measure for the grid's shading: the better the value, the deeper the ink. */
function shade(metric: LandscapeMetric, value: number, maxShare: number): number {
	if (metric === "position") return Math.max(0, Math.min(1, (4 - value) / 3));
	if (metric === "share") return maxShare > 0 ? value / maxShare : 0;
	return value;
}

const ALL_COLUMN = "all";

interface GridSort {
	/** `ALL_COLUMN` or a model id. */
	column: string;
	bestFirst: boolean;
}

function SortArrow({ active, descending }: { active: boolean; descending: boolean }) {
	const Arrow = descending ? IconArrowDown : IconArrowUp;
	// Hung off the label's left edge so the label stays centred over its column.
	return <Arrow className={cn("absolute top-1/2 right-full mr-0.5 size-3 -translate-y-1/2", !active && "invisible")} />;
}

/**
 * Scrolls the grid's own scroller, never the page, so the brand's row shows between the sticky header and the bottom
 * edge. A brand already in view stays put.
 */
function revealRow(row: HTMLTableRowElement) {
	const table = row.closest("table");
	const scroller = table?.parentElement;
	if (!table || !scroller || scroller.scrollHeight <= scroller.clientHeight) return;
	const header = table.tHead?.offsetHeight ?? 0;
	const top = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
	const bottom = top + row.offsetHeight;
	if (top >= scroller.scrollTop + header && bottom <= scroller.scrollTop + scroller.clientHeight) return;
	const visible = scroller.clientHeight - header;
	scroller.scrollTop = top - header - (visible - row.offsetHeight) / 2;
}

/** Every company on one measure, overall and per model, best first unless a column header picks another order. */
export function ModelGrid({ landscape, metric }: { landscape: Landscape; metric: LandscapeMetric }) {
	const meta = METRIC_META[metric];
	const [sort, setSort] = useState<GridSort>({ column: ALL_COLUMN, bestFirst: true });
	const brandRow = useRef<HTMLTableRowElement>(null);
	// Only on a new measure or new data: a column the user sorts by is theirs to scroll through.
	const revealedFor = useRef<{ landscape: Landscape; metric: LandscapeMetric } | null>(null);
	useEffect(() => {
		if (revealedFor.current?.landscape === landscape && revealedFor.current.metric === metric) return;
		revealedFor.current = { landscape, metric };
		if (brandRow.current) revealRow(brandRow.current);
	});
	// A model can drop out of the landscape when the filters change; its sort falls back to the overall figure.
	const column = sort.column === ALL_COLUMN || landscape.models.includes(sort.column) ? sort.column : ALL_COLUMN;
	const sortValue = (company: LandscapeCompany) =>
		column === ALL_COLUMN ? company.totals[metric] : (company.byModel[column]?.[metric] ?? null);
	const sign = (lowerIsBetter(metric) ? 1 : -1) * (sort.bestFirst ? 1 : -1);
	// Ties keep the overall order. Companies without a value go last either way.
	const rows = sortByMetric(landscape.companies, metric).sort((a, b) => {
		const x = sortValue(a);
		const y = sortValue(b);
		if (x === null || y === null) return x === null ? (y === null ? 0 : 1) : -1;
		return sign * (x - y);
	});
	const descending = sort.bestFirst !== lowerIsBetter(metric);
	const onSort = (next: string) =>
		setSort(column === next ? { column, bestFirst: !sort.bestFirst } : { column: next, bestFirst: true });
	const ariaSort = (key: string) => (column === key ? (descending ? "descending" : "ascending") : "none");
	const maxShare = Math.max(
		0,
		...landscape.companies.flatMap((c) => Object.values(c.byModel).map((v) => v.share ?? 0)),
	);
	return (
		<table className="w-full text-sm">
			{/* Sticky so the measure's columns stay labelled while a long field of competitors scrolls. */}
			<thead className="sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)]">
				<tr className="text-xs text-muted-foreground">
					{/* Takes whatever width the panel has to spare, keeping the figures together on the right. */}
					<th className="py-2.5 pl-4">
						<span className="sr-only">{m.rank()}</span>
					</th>
					<th className="w-full py-2.5 pr-4 pl-3 text-left font-medium">{m.company()}</th>
					<th className="px-2 py-2.5 font-medium" aria-sort={ariaSort(ALL_COLUMN)}>
						<button
							type="button"
							onClick={() => onSort(ALL_COLUMN)}
							className={cn(
								"relative cursor-pointer hover:text-foreground",
								column === ALL_COLUMN && "text-foreground",
							)}
						>
							<SortArrow active={column === ALL_COLUMN} descending={descending} />
							{m.all()}
						</button>
					</th>
					{landscape.models.map((model) => {
						const { label, iconId } = getModelMeta(model);
						return (
							<th key={model} className="px-1 py-2.5 font-medium" aria-sort={ariaSort(model)}>
								<Tooltip>
									<TooltipTrigger
										onClick={() => onSort(model)}
										className="flex w-full cursor-pointer justify-center hover:text-foreground"
										aria-label={m.sort_by_label({ label })}
									>
										<span className="relative">
											<SortArrow active={column === model} descending={descending} />
											<ModelIcon iconId={iconId} className="size-4" />
										</span>
									</TooltipTrigger>
									<TooltipContent>{label}</TooltipContent>
								</Tooltip>
							</th>
						);
					})}
				</tr>
			</thead>
			<tbody>
				{rows.map((company, i) => (
					<tr
						key={company.name}
						ref={company.isBrand ? brandRow : undefined}
						className={cn("border-b last:border-0", company.isBrand && "bg-muted/60")}
					>
						{/* Counts the rows in whatever order the grid is sorted, so it always reads top to bottom. */}
						<td className="py-1.5 pl-4 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</td>
						<td className="whitespace-nowrap py-1.5 pr-4 pl-3">
							<span className="flex items-center gap-2">
								<SiteIcon domain={company.domain ?? undefined} size="xs" />
								{/* Capped on phones so a long name doesn't push every figure out of view. */}
								<span
									className={cn(
										"max-w-28 truncate sm:max-w-none supports-[text-box:trim-both_cap_alphabetic]:py-1 [text-box:trim-both_cap_alphabetic]",
										company.isBrand && "font-semibold",
									)}
								>
									{company.isBrand ? <Marked>{company.name}</Marked> : company.name}
								</span>
							</span>
						</td>
						<td className="px-2 py-1.5 text-center font-semibold [text-box:trim-both_cap_alphabetic]">
							{company.totals[metric] === null ? "—" : meta.format(company.totals[metric])}
						</td>
						{landscape.models.map((model) => {
							const value = company.byModel[model]?.[metric] ?? null;
							return (
								<td key={model} className="px-1 py-1">
									<div
										className={cn("min-w-12 rounded py-1 text-center text-xs", metric !== "position" && "tabular-nums")}
										style={{
											background:
												value === null
													? undefined
													: `color-mix(in oklab, var(--primary) ${Math.round(5 + shade(metric, value, maxShare) * 27)}%, transparent)`,
										}}
									>
										{value === null ? "—" : meta.format(value)}
									</div>
								</td>
							);
						})}
					</tr>
				))}
			</tbody>
		</table>
	);
}

const MEASURES = LANDSCAPE_METRICS.map((metric) => ({ metric, meta: METRIC_META[metric] }));

export function CompetitiveLandscape({ landscape, loading }: { landscape?: Landscape; loading: boolean }) {
	const [metric, setMetric] = useState<LandscapeMetric>("visibility");
	const colors = useCompanyColors(landscape);
	const meta = METRIC_META[metric];
	return (
		<Section
			title={
				<InfoTitle title={m.competitive_landscape()}>
					<p>{MEASURE_INFO[metric]()}</p>
					<p>
						{m.the_chart_shows_how({
							short: meta.short.toLowerCase(),
							competitorCount: CHARTED_COMPETITORS,
						})}
					</p>
				</InfoTitle>
			}
			description={m.competitive_landscape_detail()}
			actions={
				<Segmented
					label={m.measure()}
					value={metric}
					onChange={setMetric}
					segments={MEASURES.map(({ metric: value, meta: { short } }) => ({ value, label: short }))}
				/>
			}
			flush
		>
			<div className="grid gap-px border-t bg-border lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
				<div className="h-[300px] min-w-0 bg-card py-4 pr-4 pl-1 lg:h-[340px]">
					{loading || !landscape ? (
						<Skeleton className="ml-3 h-full" />
					) : (
						<CompanyTrendChart
							dates={landscape.dates}
							companies={chartedCompanies(landscape, metric).map((c) => ({
								name: c.name,
								isBrand: c.isBrand,
								color: colors.get(c.name) ?? OTHERS_COLOR,
								values: c.series[metric],
							}))}
							format={meta.format}
							lowerIsBetter={lowerIsBetter(metric)}
							height="fill"
						/>
					)}
				</div>
				{/* A long list of competitors scrolls here rather than stretching the page. */}
				<div className="max-h-[340px] min-w-0 overflow-auto bg-card">
					{loading || !landscape ? (
						<Skeleton className="m-4 h-[260px]" />
					) : (
						<ModelGrid landscape={landscape} metric={metric} />
					)}
				</div>
			</div>
		</Section>
	);
}
