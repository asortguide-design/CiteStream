import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@workspace/ui/components/chart";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { assistantLabel } from "@/lib/ai-referrers";
import { formatShortDate } from "@/lib/chart-utils";
import { useChartColors } from "@/lib/company-colors";
import type { TrafficSeries, WeekPoint } from "@/lib/traffic";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

const DAILY_UP_TO = 45;

/** Days while they fit, then weeks counted back from the last day so the newest bar is a full one. */
function buckets(dates: string[]): { from: number; to: number }[] {
	if (dates.length <= DAILY_UP_TO) return dates.map((_, index) => ({ from: index, to: index }));
	const weeks: { from: number; to: number }[] = [];
	for (let to = dates.length - 1; to >= 0; to -= 7) weeks.unshift({ from: Math.max(0, to - 6), to });
	return weeks.filter((week) => week.to - week.from === 6);
}

export function VisitsChart({ dates, series }: { dates: string[]; series: TrafficSeries[] }) {
	const colors = useChartColors();
	const config: ChartConfig = Object.fromEntries(
		series.map((s, index) => [
			s.assistant,
			{ label: assistantLabel(s.assistant), color: colors[index % colors.length] },
		]),
	);
	const weekly = dates.length > DAILY_UP_TO;
	const data = buckets(dates).map(({ from, to }) => ({
		date: dates[from],
		...Object.fromEntries(
			series.map((s) => [s.assistant, s.values.slice(from, to + 1).reduce((sum, value) => sum + value, 0)]),
		),
	}));
	return (
		<div>
			<ChartContainer
				config={config}
				className="aspect-auto h-60 w-full"
				role="img"
				aria-label={m.visits_by_assistant_label({
					list: series
						.map((s) => `${assistantLabel(s.assistant)} ${s.sessions.toLocaleString(getLocale())}`)
						.join(", "),
				})}
			>
				<BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
					<CartesianGrid vertical={false} />
					<XAxis
						dataKey="date"
						tickLine={false}
						axisLine={false}
						tickMargin={8}
						minTickGap={32}
						tickFormatter={formatShortDate}
					/>
					<YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
					<ChartTooltip
						content={
							<ChartTooltipContent
								labelFormatter={(value) =>
									weekly ? m.week_from({ date: formatShortDate(String(value)) }) : formatShortDate(String(value))
								}
							/>
						}
					/>
					{series.map((s) => (
						<Bar
							key={s.assistant}
							dataKey={s.assistant}
							stackId="visits"
							fill={`var(--color-${s.assistant})`}
							isAnimationActive={false}
						/>
					))}
				</BarChart>
			</ChartContainer>
			<ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
				{series.map((s, index) => (
					<li key={s.assistant} className="flex items-center gap-1.5">
						<span className="size-2.5 rounded-[2px]" style={{ backgroundColor: colors[index % colors.length] }} />
						{assistantLabel(s.assistant)}
						<span className="text-muted-foreground tabular-nums">{s.sessions.toLocaleString(getLocale())}</span>
					</li>
				))}
			</ul>
		</div>
	);
}

/** Two rows of bars over the same weeks. Each keeps its own scale, so heights compare along a row, not between them. */
export function WeekByWeek({ weeks }: { weeks: WeekPoint[] }) {
	const most = Math.max(1, ...weeks.map((week) => week.visits));
	const lane = (title: string, cell: (week: WeekPoint) => { height: number; label: string }, bar: string) => (
		<tr>
			<th scope="row" className="sticky left-0 z-10 w-28 bg-card pr-3 text-left align-bottom text-sm font-medium">
				{title}
			</th>
			{weeks.map((week) => {
				const { height, label } = cell(week);
				return (
					<td key={week.from} className="px-1 pt-3 align-bottom">
						<span className="mb-1 block text-center text-xs tabular-nums">{label}</span>
						<span className="flex h-14 items-end border-b" aria-hidden="true">
							<span className={`mx-auto w-full max-w-10 rounded-t-sm ${bar}`} style={{ height: `${height * 100}%` }} />
						</span>
					</td>
				);
			})}
		</tr>
	);
	return (
		<div className="overflow-x-auto">
			<table className="w-full min-w-max table-fixed" style={{ minWidth: `${7 + weeks.length * 3.25}rem` }}>
				<tbody>
					{lane(
						m.visits(),
						(week) => ({ height: week.visits / most, label: week.visits.toLocaleString(getLocale()) }),
						"bg-primary/60",
					)}
					{lane(
						m.mention_rate(),
						(week) => ({
							height: week.mentionRate ?? 0,
							label: week.mentionRate === null ? m.none_short() : `${Math.round(week.mentionRate * 100)}%`,
						}),
						"bg-marker",
					)}
				</tbody>
				<tfoot>
					<tr>
						<th scope="row" className="sticky left-0 bg-card pt-2 text-left text-xs font-normal text-muted-foreground">
							{m.week_starting()}
						</th>
						{weeks.map((week) => (
							<td key={week.from} className="px-1 pt-2 text-center text-xs whitespace-nowrap text-muted-foreground">
								{formatShortDate(week.from)}
							</td>
						))}
					</tr>
				</tfoot>
			</table>
		</div>
	);
}
