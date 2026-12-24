import { Skeleton } from "@workspace/ui/components/skeleton";
import { Tooltip as ChartTooltip, Line, LineChart, ResponsiveContainer, YAxis } from "recharts";
import { InfoTip } from "@/components/info-tip";
import { Marked } from "@/components/kit";
import { RichMessage } from "@/components/rich-message";
import { formatShortDate, getDaysFromLookback } from "@/lib/chart-utils";
import type { LookbackPeriod } from "@/lib/lookback";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

interface VisibilityTimeSeriesPoint {
	date: string;
	visibility: number | null;
}

interface VisibilityBarProps {
	currentVisibilityPct: number;
	totalRuns: number;
	totalPrompts: number;
	totalCitations: number;
	visibilityTimeSeries: VisibilityTimeSeriesPoint[];
	lookback: LookbackPeriod;
	isLoading?: boolean;
}

const LINE = {
	type: "monotone",
	dataKey: "value",
	dot: false,
	connectNulls: true,
	isAnimationActive: false,
	strokeLinecap: "round",
} as const;

function PointTooltip({
	active,
	payload,
}: {
	active?: boolean;
	payload?: { payload: { date: string; visibility: number | null } }[];
}) {
	const point = payload?.[0]?.payload;
	if (!active || !point || point.visibility === null) return null;
	return (
		<div className="whitespace-nowrap rounded-md border bg-background px-2 py-1 text-xs shadow-sm">
			<span className="text-muted-foreground">{formatShortDate(point.date)}</span>
			<span className="ml-2 font-medium tabular-nums">{Math.round(point.visibility)}%</span>
		</div>
	);
}

export function VisibilityBar({
	currentVisibilityPct,
	totalRuns,
	totalPrompts,
	totalCitations,
	visibilityTimeSeries,
	lookback,
	isLoading = false,
}: VisibilityBarProps) {
	if (isLoading) {
		return <VisibilityBarSkeleton />;
	}

	// Don't render if no data
	if (totalRuns === 0) {
		return null;
	}

	// A week or less is too few points for the sparkline to read as a trend.
	const showChart = getDaysFromLookback(lookback) > 7;

	const chartData = visibilityTimeSeries.map((point) => ({
		date: point.date,
		value: point.visibility ?? 0,
		visibility: point.visibility,
	}));

	return (
		<div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-lg border bg-card px-4 py-2">
			{/* Left side: visibility + chart + info */}
			<div className="flex items-center gap-2 min-w-0 shrink-0">
				<span className="text-lg font-semibold whitespace-nowrap">
					<Marked>{currentVisibilityPct}%</Marked> <span className="font-normal">{m.visibility()}</span>
				</span>

				{showChart && (
					<div className="w-32 h-8 hidden sm:block shrink-0">
						<ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 1, height: 1 }}>
							<LineChart data={chartData} margin={{ top: 5, right: 4, left: 4, bottom: 5 }}>
								<YAxis domain={[0, "auto"]} hide />
								<ChartTooltip
									cursor={{ stroke: "var(--border)" }}
									content={<PointTooltip />}
									allowEscapeViewBox={{ x: true, y: true }}
									wrapperStyle={{ zIndex: 50 }}
									isAnimationActive={false}
								/>
								<Line {...LINE} stroke="var(--marker)" strokeWidth={6} activeDot={false} />
								<Line
									{...LINE}
									stroke="var(--primary)"
									strokeWidth={1.75}
									activeDot={{ r: 2.5, fill: "var(--primary)", strokeWidth: 0 }}
								/>
							</LineChart>
						</ResponsiveContainer>
					</div>
				)}

				<InfoTip title={m.visibility()}>{m.ai_visibility_tooltip({ totalPrompts })}</InfoTip>
			</div>

			{/* Right side: stats */}
			<div className="flex items-center gap-x-4 text-xs whitespace-nowrap text-muted-foreground sm:text-sm">
				<span>
					<RichMessage
						message={m.prompts_count}
						inputs={{ count: totalPrompts, formatted: totalPrompts.toLocaleString(getLocale()) }}
						tags={{ count: (children) => <span className="font-medium text-foreground">{children}</span> }}
					/>
				</span>
				<span>
					<RichMessage
						message={m.runs_count}
						inputs={{ count: totalRuns, formatted: totalRuns.toLocaleString(getLocale()) }}
						tags={{ count: (children) => <span className="font-medium text-foreground">{children}</span> }}
					/>
				</span>
				<span>
					<RichMessage
						message={m.citations_count}
						inputs={{ count: totalCitations, formatted: totalCitations.toLocaleString(getLocale()) }}
						tags={{ count: (children) => <span className="font-medium text-foreground">{children}</span> }}
					/>
				</span>
			</div>
		</div>
	);
}

export function VisibilityBarSkeleton() {
	return (
		<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 min-h-12 px-4 py-2 rounded-lg border bg-muted/30">
			<div className="flex items-center gap-3">
				<Skeleton className="h-6 sm:h-7 w-36" />
				<Skeleton className="h-6 w-24 hidden sm:block" />
			</div>
			<div className="flex items-center gap-x-3">
				<Skeleton className="h-4 sm:h-5 w-16" />
				<Skeleton className="h-4 sm:h-5 w-14" />
				<Skeleton className="h-4 sm:h-5 w-20" />
			</div>
		</div>
	);
}

export function VisibilityBarEmpty() {
	return (
		<div className="flex items-center min-h-12 px-4 py-2 rounded-lg border border-border/60 bg-muted/20">
			<span className="text-sm text-muted-foreground">{m.no_visibility_data_for()}</span>
		</div>
	);
}
