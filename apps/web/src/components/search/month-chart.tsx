import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@workspace/ui/components/chart";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { dateFormatter } from "@/lib/date-formatter";

const monthLabel = (month: string, year: "numeric" | undefined) =>
	dateFormatter({ month: "short", year, timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

export interface MonthSeries {
	key: string;
	label: string;
	color: string;
}

/** Bars per month, side by side when there is more than one series. */
export function MonthChart({
	data,
	series,
	label,
}: {
	data: ({ month: string } & Record<string, string | number>)[];
	series: MonthSeries[];
	label: string;
}) {
	const config: ChartConfig = Object.fromEntries(series.map(({ key, label, color }) => [key, { label, color }]));
	return (
		<div>
			<ChartContainer config={config} className="aspect-auto h-52 w-full" role="img" aria-label={label}>
				<BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2}>
					<CartesianGrid vertical={false} />
					<XAxis
						dataKey="month"
						tickLine={false}
						axisLine={false}
						tickMargin={8}
						minTickGap={16}
						tickFormatter={(month) => monthLabel(month, undefined)}
					/>
					<YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
					<ChartTooltip
						content={<ChartTooltipContent labelFormatter={(month) => monthLabel(String(month), "numeric")} />}
					/>
					{series.map(({ key }) => (
						<Bar key={key} dataKey={key} fill={`var(--color-${key})`} maxBarSize={36} isAnimationActive={false} />
					))}
				</BarChart>
			</ChartContainer>
			{series.length > 1 && (
				<ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
					{series.map(({ key, label, color }) => (
						<li key={key} className="flex items-center gap-1.5">
							<span className="size-2.5 rounded-[2px]" style={{ backgroundColor: color }} />
							{label}
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
