import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";
import { Tooltip as ChartTooltip, Line, LineChart, ResponsiveContainer, YAxis } from "recharts";
import { InfoTip } from "@/components/info-tip";
import { formatShortDate } from "@/lib/chart-utils";
import { m } from "@/paraglide/messages";

export interface TrendPoint {
	date: string;
	value: number | null;
}

function PointTooltip({
	active,
	payload,
	format,
}: {
	active?: boolean;
	payload?: readonly { payload?: TrendPoint }[];
	format: (value: number) => string;
}) {
	const point = payload?.[0]?.payload;
	if (!active || !point || point.value === null) return null;
	return (
		<div className="rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap shadow-sm">
			<span className="text-muted-foreground">{formatShortDate(point.date)}</span>
			<span className="ml-2 font-medium tabular-nums">{format(point.value)}</span>
		</div>
	);
}

/** The brand's own line, in ink over the marker. */
export function TrendLine({
	series,
	format,
	lowerIsBetter = false,
}: {
	series: TrendPoint[];
	format: (value: number) => string;
	lowerIsBetter?: boolean;
}) {
	const line = {
		dataKey: "value",
		type: "monotone",
		dot: false,
		connectNulls: true,
		isAnimationActive: false,
	} as const;
	return (
		<ResponsiveContainer width="100%" height="100%">
			<LineChart data={series} margin={{ top: 6, right: 4, bottom: 6, left: 4 }}>
				<YAxis hide domain={["dataMin", "dataMax"]} reversed={lowerIsBetter} />
				<ChartTooltip
					cursor={{ stroke: "var(--border)" }}
					content={<PointTooltip format={format} />}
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

/** `text` is the size of the change without its sign. */
export function MeasureChange({
	change,
	text,
	title = m.change_over_selected_period(),
	lowerIsBetter = false,
}: {
	change: number;
	text: string;
	title?: string;
	lowerIsBetter?: boolean;
}) {
	const improved = lowerIsBetter ? change < 0 : change > 0;
	return (
		<span className={cn("text-sm font-medium", improved ? "text-positive" : "text-negative")} title={title}>
			{change > 0 ? `+${text}` : `−${text}`}
		</span>
	);
}

/** What a measure shows: its name, its figure with anything beside it, and its line. */
export function MeasureBody({
	label,
	value,
	beside,
	loading,
	children,
}: {
	label: string;
	value: string | null;
	beside?: ReactNode;
	loading: boolean;
	children?: ReactNode;
}) {
	return (
		<>
			<span className="block truncate pr-6 text-sm text-muted-foreground group-hover:text-foreground">{label}</span>
			<span className="mt-1 flex min-h-9 flex-wrap items-baseline gap-x-2 gap-y-0.5">
				{loading ? (
					<Skeleton className="h-8 w-20" />
				) : (
					<>
						<span className="text-[1.75rem] leading-9 font-semibold tracking-tight">{value ?? "—"}</span>
						{beside}
					</>
				)}
			</span>
			<span className="mt-1 block h-11">{children}</span>
		</>
	);
}

export function MeasureInfo({ title, children }: { title: string; children: ReactNode }) {
	return (
		<span className="absolute top-3 right-3 flex h-5 items-center">
			<InfoTip title={title}>{children}</InfoTip>
		</span>
	);
}

export function MeasureGrid({ children }: { children: ReactNode }) {
	return (
		<div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-4">{children}</div>
	);
}
