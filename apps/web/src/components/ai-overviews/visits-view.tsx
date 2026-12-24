/** The Search Console side: how often Google's AI answers showed the brand's own site, and the clicks. */
import { IconAlertTriangle, IconPlugConnected } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { useState } from "react";
import { CompanyTrendChart } from "@/components/company-trend-chart";
import { LookbackDropdown } from "@/components/filter-bar";
import { InfoTitle } from "@/components/info-tip";
import { EmptyState, Marked, Meter, Section } from "@/components/kit";
import { MeasureBody, MeasureChange, MeasureGrid, MeasureInfo, TrendLine } from "@/components/overview/measure-tile";
import { RichMessage } from "@/components/rich-message";
import { Segmented } from "@/components/segmented";
import { formatNumber, pagePath } from "@/components/trust/format";
import { useAiVisits } from "@/hooks/use-ai-overviews";
import { useBrand } from "@/hooks/use-brands";
import { useListFilters } from "@/hooks/use-list-filters";
import { useBrandParams } from "@/hooks/use-route-params";
import {
	AI_VISIT_METRICS,
	type AiOverviewSources,
	type AiVisitFigure,
	type AiVisitMetric,
	type AiVisits,
	type VisitRow,
} from "@/lib/ai-overviews";
import { formatShortDate } from "@/lib/chart-utils";
import { useChartColors } from "@/lib/company-colors";
import { twoLetterCountry } from "@/lib/country-codes";
import { countryName } from "@/lib/market-names";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { AiVisitsReport } from "@/server/ai-overviews-core";

const PAGES_SHOWN = 10;
const COUNTRIES_SHOWN = 8;

const whole = (value: number) => formatNumber(value, 0);
/** One decimal, because most click rates are only a few percent. */
const percent = (value: number) =>
	new Intl.NumberFormat(getLocale(), { style: "percent", maximumFractionDigits: 1 }).format(value);

const METRICS: Record<
	AiVisitMetric,
	{ label: () => string; info: () => string; format: (value: number) => string; isRate: boolean }
> = {
	clicks: { label: m.clicks, info: m.ai_clicks_info, format: whole, isRate: false },
	impressions: { label: m.impressions, info: m.ai_impressions_info, format: whole, isRate: false },
	clickRate: { label: m.click_rate, info: m.ai_click_rate_info, format: percent, isRate: true },
	clickShare: { label: m.share_of_google_clicks, info: m.share_of_google_clicks_info, format: percent, isRate: true },
};

function Change({ metric, figure, days }: { metric: AiVisitMetric; figure: AiVisitFigure; days: number }) {
	const { value, before } = figure;
	if (value === null || before === null || value === before) return null;
	const { isRate } = METRICS[metric];
	const change = value - before;
	// A rate moves in points. A count moves in percent, which means nothing when it started from zero.
	const points = formatNumber(Math.abs(change) * 100);
	const text = isRate
		? m.count_points({ count: points })
		: before > 0
			? percent(Math.abs(change) / before)
			: whole(change);
	if (isRate && points === formatNumber(0)) return null;
	return (
		<MeasureChange
			change={change}
			text={text}
			title={m.was_value_days_before({ value: METRICS[metric].format(before), days })}
		/>
	);
}

function VisitMeasures({ visits, days }: { visits: AiVisits; days: number }) {
	return (
		<MeasureGrid>
			{AI_VISIT_METRICS.map((metric) => {
				const { label, info, format } = METRICS[metric];
				const figure = visits.figures[metric];
				return (
					<div key={metric} className="relative min-w-0 bg-card px-4 pt-3 pb-2">
						<MeasureBody
							label={label()}
							value={figure.value === null ? null : format(figure.value)}
							loading={false}
							beside={<Change metric={metric} figure={figure} days={days} />}
						>
							{figure.value !== null && <TrendLine series={figure.series} format={format} />}
						</MeasureBody>
						<MeasureInfo title={label()}>{info()}</MeasureInfo>
					</div>
				);
			})}
		</MeasureGrid>
	);
}

function TopPages({ pages }: { pages: VisitRow[] }) {
	const [all, setAll] = useState(false);
	const shown = all ? pages : pages.slice(0, PAGES_SHOWN);
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead className="pl-4">{m.your_page()}</TableHead>
					<TableHead className="text-right">{m.clicks()}</TableHead>
					<TableHead className="pr-4 text-right">{m.impressions()}</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{shown.map((page) => (
					<TableRow key={page.key}>
						<TableCell className="max-w-0 min-w-32 pl-4">
							<a
								href={page.key}
								target="_blank"
								rel="noreferrer"
								title={page.key}
								className="block truncate underline-offset-4 hover:underline"
							>
								{pagePath(page.key)}
							</a>
						</TableCell>
						<TableCell className="w-20 text-right font-medium tabular-nums">{whole(page.clicks)}</TableCell>
						<TableCell className="w-28 pr-4 text-right tabular-nums">{whole(page.impressions)}</TableCell>
					</TableRow>
				))}
				{pages.length > shown.length && (
					<TableRow>
						<TableCell colSpan={3} className="px-4">
							<button
								type="button"
								onClick={() => setAll(true)}
								className="font-medium text-primary underline-offset-4 hover:underline"
							>
								{m.see_all_count({ count: whole(pages.length) })}
							</button>
						</TableCell>
					</TableRow>
				)}
			</TableBody>
		</Table>
	);
}

function VisitTrend({ visits, brand }: { visits: AiVisits; brand: string }) {
	const [metric, setMetric] = useState<AiVisitMetric>("impressions");
	const [ink] = useChartColors();
	return (
		<Section
			title={<InfoTitle title={m.your_site_in_ai_answers()}>{METRICS[metric].info()}</InfoTitle>}
			description={m.your_site_in_ai_answers_detail()}
			actions={
				<Segmented
					label={m.measure()}
					value={metric}
					onChange={setMetric}
					segments={AI_VISIT_METRICS.map((value) => ({ value, label: METRICS[value].label() }))}
				/>
			}
			flush
		>
			<div className="grid gap-px border-t bg-border lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
				<div className="h-[300px] min-w-0 bg-card py-4 pr-4 pl-1 lg:h-[340px]">
					<CompanyTrendChart
						dates={visits.dates}
						companies={[
							{
								name: brand,
								isBrand: true,
								color: ink,
								values: visits.figures[metric].series.map((point) => point.value),
							},
						]}
						format={METRICS[metric].format}
						height="fill"
					/>
				</div>
				<div className="max-h-[340px] min-w-0 overflow-auto bg-card">
					<TopPages pages={visits.pages} />
				</div>
			</div>
		</Section>
	);
}

/** Impressions split across `rows`, the biggest first. */
function Split({
	title,
	nameLabel,
	rows,
	nameOf,
}: {
	title: string;
	nameLabel: string;
	rows: VisitRow[];
	nameOf: (key: string) => string;
}) {
	const most = Math.max(...rows.map((row) => row.impressions), 1);
	return (
		<Section title={title} flush>
			<Table className="border-t">
				<TableHeader>
					<TableRow>
						<TableHead className="pl-4">{nameLabel}</TableHead>
						<TableHead />
						<TableHead className="text-right">{m.impressions()}</TableHead>
						<TableHead className="pr-4 text-right">{m.clicks()}</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{rows.map((row) => (
						<TableRow key={row.key}>
							<TableCell className="pl-4">{nameOf(row.key)}</TableCell>
							<TableCell className="w-1/3">
								<Meter value={row.impressions / most} />
							</TableCell>
							<TableCell className="text-right tabular-nums">{whole(row.impressions)}</TableCell>
							<TableCell className="pr-4 text-right font-medium tabular-nums">{whole(row.clicks)}</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</Section>
	);
}

const DEVICE_NAMES: Record<string, () => string> = {
	DESKTOP: m.device_desktop,
	MOBILE: m.device_mobile,
	TABLET: m.device_tablet,
};

const placeName = (code: string) => {
	const country = twoLetterCountry(code);
	return country ? countryName(country) : m.unknown_country();
};

const biggestFirst = (rows: VisitRow[]) =>
	[...rows].sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);

function Report({ report, brand }: { report: AiVisitsReport & { visits: AiVisits }; brand: string }) {
	const { window, visits } = report;
	const { clicks, impressions } = visits.figures;
	return (
		<div className="space-y-5">
			<div>
				<p className="text-[1.375rem] leading-snug font-semibold tracking-tight text-balance sm:text-2xl">
					<RichMessage
						message={m.ai_answers_showed_site}
						inputs={{
							brand,
							impressions: whole(impressions.value ?? 0),
							clicks: whole(clicks.value ?? 0),
							impressionCount: impressions.value ?? 0,
							clickCount: clicks.value ?? 0,
						}}
						tags={{ brand: (children) => <Marked>{children}</Marked> }}
					/>
				</p>
				<p className="mt-1.5 max-w-[85ch] text-sm text-pretty text-muted-foreground">
					{m.ai_visits_period({ from: formatShortDate(visits.dates[0]), to: formatShortDate(window.to) })}{" "}
					{m.google_counts_ai_together()}
				</p>
			</div>
			<VisitMeasures visits={visits} days={window.days} />
			<VisitTrend visits={visits} brand={brand} />
			<div className="grid items-start gap-5 lg:grid-cols-2">
				<Split
					title={m.countries()}
					nameLabel={m.country()}
					rows={biggestFirst(visits.countries).slice(0, COUNTRIES_SHOWN)}
					nameOf={placeName}
				/>
				<Split
					title={m.devices()}
					nameLabel={m.device()}
					rows={biggestFirst(visits.devices)}
					nameOf={(device) => DEVICE_NAMES[device.toUpperCase()]?.() ?? device}
				/>
			</div>
		</div>
	);
}

function DataSourcesLink() {
	return (
		<Link to="/app/org/$org/brand/$brand/search-sources" params={useBrandParams()} className={buttonVariants()}>
			{m.open_data_sources()}
		</Link>
	);
}

function Visits() {
	const { data: brand } = useBrand();
	const { lookback } = useListFilters();
	const { data: report, error, isPending, isFetching, refetch } = useAiVisits(lookback);
	const errorMessage = useWriteErrorMessage();
	if (isPending) {
		return (
			<div className="space-y-5" aria-busy="true">
				<p className="text-sm text-muted-foreground">{m.asking_google()}</p>
				<Skeleton className="h-32" />
				<Skeleton className="h-96" />
			</div>
		);
	}
	if (error) {
		return (
			<EmptyState
				icon={IconAlertTriangle}
				title={m.couldnt_load_this()}
				action={
					<div className="flex flex-wrap gap-2">
						<Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
							{m.try_again()}
						</Button>
						<DataSourcesLink />
					</div>
				}
			>
				{errorMessage(error, m.console_unknown_problem())}
			</EmptyState>
		);
	}
	if (!report) return <EmptyState title={m.google_still_counting()}>{m.google_still_counting_detail()}</EmptyState>;
	if (!report.visits) return <EmptyState title={m.no_ai_visits()}>{m.no_ai_visits_detail()}</EmptyState>;
	return <Report report={{ ...report, visits: report.visits }} brand={brand?.name ?? ""} />;
}

export function VisitsView({ connection }: { connection: AiOverviewSources["searchConsole"] }) {
	if (!connection.on || !connection.connected) {
		return (
			<EmptyState
				icon={IconPlugConnected}
				title={connection.connected ? m.search_console_is_off() : m.connect_search_console()}
				action={<DataSourcesLink />}
			>
				{connection.connected ? m.source_is_off() : m.connect_console_for_ai()}
			</EmptyState>
		);
	}
	return (
		<div className="space-y-5">
			<LookbackDropdown />
			<Visits />
		</div>
	);
}
