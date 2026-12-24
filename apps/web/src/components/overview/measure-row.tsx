import { Link } from "@tanstack/react-router";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { Tooltip as ChartTooltip, Line, LineChart, ResponsiveContainer, YAxis } from "recharts";
import { InfoTip } from "@/components/info-tip";
import { Pill, type Tone } from "@/components/kit";
import { useBrandParams } from "@/hooks/use-route-params";
import { formatShortDate } from "@/lib/chart-utils";
import { brandRank, LANDSCAPE_METRICS, type LandscapeMetric, lowerIsBetter } from "@/lib/landscape";
import { type Grade, METRIC_META } from "@/lib/overview-metrics";
import { m } from "@/paraglide/messages";
import type { DashboardSummaryResponse, OverviewCard } from "@/server/dashboard";

const GRADES: Record<Grade, { tone: Tone; label: () => string }> = {
	good: { tone: "positive", label: m.good },
	fair: { tone: "neutral", label: m.fair },
	poor: { tone: "caution", label: m.poor },
};

function Change({ metric, change }: { metric: LandscapeMetric; change: number | null }) {
	if (change === null || Math.abs(change) < 0.005) return null;
	const improved = lowerIsBetter(metric) ? change < 0 : change > 0;
	const text = METRIC_META[metric].formatChange(change);
	return (
		<span
			className={cn("text-sm font-medium", improved ? "text-positive" : "text-negative")}
			title={m.change_over_selected_period()}
		>
			{change > 0 ? `+${text}` : `−${text}`}
		</span>
	);
}

function PointTooltip({
	active,
	payload,
	metric,
}: {
	active?: boolean;
	payload?: readonly { payload?: { date: string; value: number | null } }[];
	metric: LandscapeMetric;
}) {
	const point = payload?.[0]?.payload;
	if (!active || !point || point.value === null) return null;
	return (
		<div className="rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap shadow-sm">
			<span className="text-muted-foreground">{formatShortDate(point.date)}</span>
			<span className="ml-2 font-medium tabular-nums">{METRIC_META[metric].format(point.value)}</span>
		</div>
	);
}

function TrendLine({ metric, card }: { metric: LandscapeMetric; card: OverviewCard }) {
	const line = {
		dataKey: "value",
		type: "monotone",
		dot: false,
		connectNulls: true,
		isAnimationActive: false,
	} as const;
	return (
		<ResponsiveContainer width="100%" height="100%">
			<LineChart data={card.series} margin={{ top: 6, right: 4, bottom: 6, left: 4 }}>
				<YAxis hide domain={["dataMin", "dataMax"]} reversed={lowerIsBetter(metric)} />
				<ChartTooltip
					cursor={{ stroke: "var(--border)" }}
					content={<PointTooltip metric={metric} />}
					position={{ y: -12 }}
					offset={12}
				/>
				<Line {...line} stroke="var(--marker)" strokeWidth={7} strokeLinecap="round" activeDot={false} />
				<Line
					{...line}
					stroke="var(--primary)"
					strokeWidth={2}
					activeDot={{ r: 3.5, fill: "var(--primary)", strokeWidth: 0 }}
				/>
			</LineChart>
		</ResponsiveContainer>
	);
}

function Measure({
	metric,
	card,
	rank,
	loading,
}: {
	metric: LandscapeMetric;
	card?: OverviewCard;
	rank: number;
	loading: boolean;
}) {
	const meta = METRIC_META[metric];
	const params = useBrandParams();
	const value = card?.value ?? null;
	const grade = value === null ? null : GRADES[meta.grade(value, rank)];
	return (
		<div className="relative min-w-0 bg-card">
			<Link
				to={meta.page}
				params={params}
				aria-label={m.label_view_details({ label: meta.label })}
				className="group block h-full px-4 pt-3 pb-2 hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
			>
				<span className="block truncate pr-6 text-sm text-muted-foreground group-hover:text-foreground">
					{meta.label}
				</span>
				<span className="mt-1 flex min-h-9 flex-wrap items-baseline gap-x-2 gap-y-0.5">
					{loading ? (
						<Skeleton className="h-8 w-20" />
					) : (
						<>
							<span className="text-[1.75rem] leading-9 font-semibold tracking-tight">
								{value === null ? "—" : meta.format(value)}
							</span>
							<Change metric={metric} change={card?.change ?? null} />
							{grade && (
								<Pill tone={grade.tone} className="self-center">
									{grade.label()}
								</Pill>
							)}
						</>
					)}
				</span>
				{/* Recharts forces an arrow cursor, which would make this part look unclickable. */}
				<span className="mt-1 block h-11 [&_*]:cursor-pointer!">
					{card && value !== null && <TrendLine metric={metric} card={card} />}
				</span>
			</Link>
			{/* Beside the link rather than in it: a button can't sit inside a link. */}
			<span className="absolute top-3 right-3 flex h-5 items-center">
				<InfoTip title={meta.label}>{meta.info}</InfoTip>
			</span>
		</div>
	);
}

/** The four measures in one ruled row, each leading to its page. */
export function MeasureRow({ summary, loading }: { summary?: DashboardSummaryResponse; loading: boolean }) {
	return (
		<div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-4">
			{LANDSCAPE_METRICS.map((metric) => (
				<Measure
					key={metric}
					metric={metric}
					card={summary?.cards[metric]}
					rank={summary ? brandRank(summary.landscape, metric) : 0}
					loading={loading}
				/>
			))}
		</div>
	);
}
