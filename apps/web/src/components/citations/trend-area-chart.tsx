import { type ChartConfig, ChartContainer, ChartTooltip } from "@workspace/ui/components/chart";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { InfoTitle } from "@/components/info-tip";
import { Section } from "@/components/kit";
import { formatLongDate, formatShortDate } from "@/lib/chart-utils";
import { OTHERS_COLOR } from "@/lib/company-colors";

export function TrendAreaChart({
	title,
	tooltip,
	data,
	keys,
	meta,
}: {
	title: string;
	tooltip: string;
	data: Array<Record<string, number | string>>;
	keys: string[];
	meta: Record<string, { label: string; color: string }>;
}) {
	// Callers pass exactly the keys that appear (same lists the tab filters use).
	const present = keys;
	// Display order: largest band first, "other" always last.
	const totals = new Map(
		present.map((k) => [k, data.reduce((s, d) => s + (typeof d[k] === "number" ? (d[k] as number) : 0), 0)]),
	);
	const ordered = [...present].sort((a, b) =>
		a === "other" ? 1 : b === "other" ? -1 : (totals.get(b) ?? 0) - (totals.get(a) ?? 0),
	);
	const config: ChartConfig = Object.fromEntries(
		ordered.map((k) => [k, { label: meta[k]?.label ?? k, color: meta[k]?.color ?? OTHERS_COLOR }]),
	);
	return (
		<Section title={<InfoTitle title={title}>{tooltip}</InfoTitle>}>
			<ChartContainer config={config} className="aspect-auto h-[200px] w-full">
				<AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
					<CartesianGrid vertical={false} strokeDasharray="3 3" />
					<XAxis
						dataKey="date"
						tickLine={false}
						axisLine={false}
						tickMargin={8}
						minTickGap={50}
						tick={{ fontSize: 11 }}
						tickFormatter={(value) => formatShortDate(String(value))}
					/>
					<YAxis
						tickLine={false}
						axisLine={false}
						tickMargin={8}
						domain={[0, 100]}
						ticks={[0, 25, 50, 75, 100]}
						tick={{ fontSize: 11 }}
						tickFormatter={(value) => `${value}%`}
					/>
					<ChartTooltip
						isAnimationActive={false}
						cursor={false}
						content={({ active, payload, label }) => {
							if (!active || !payload?.length) return null;
							const dp = payload[0]?.payload as Record<string, number | string> | undefined;
							const formattedDate = formatLongDate(String(label));
							const rows = ordered
								.map((k) => ({ k, value: (dp?.[k] as number | undefined) ?? 0 }))
								.filter((r) => r.value > 0);
							return (
								<div className="border-border/50 bg-background grid min-w-[10rem] items-start gap-1.5 rounded-md border px-2.5 py-1.5 text-xs shadow-sm">
									<div className="font-medium">{formattedDate}</div>
									<div className="grid gap-1">
										{rows.map((r) => (
											<div key={r.k} className="flex items-center gap-2">
												<span
													className="shrink-0 rounded-[2px] h-2.5 w-2.5"
													style={{ backgroundColor: meta[r.k]?.color ?? OTHERS_COLOR }}
												/>
												<span className="text-muted-foreground">{meta[r.k]?.label ?? r.k}</span>
												<span className="ml-auto font-medium tabular-nums">{r.value}%</span>
											</div>
										))}
									</div>
								</div>
							);
						}}
					/>
					{/* Render bottom-up (reverse of display order) so the largest band sits
						    on top and Other at the bottom; tooltip lists in the same order. */}
					{[...ordered].reverse().map((k) => (
						<Area
							key={k}
							dataKey={k}
							type="monotone"
							stackId="1"
							stroke="var(--card)"
							fill={`var(--color-${k})`}
							fillOpacity={0.9}
							strokeWidth={1}
						/>
					))}
				</AreaChart>
			</ChartContainer>
			<ul className="flex flex-wrap gap-x-4 gap-y-1 pt-3 text-xs text-muted-foreground">
				{ordered.map((key) => (
					<li key={key} className="flex items-center gap-1.5">
						<span className="size-2.5 rounded-[3px]" style={{ backgroundColor: config[key]?.color }} />
						{config[key]?.label}
					</li>
				))}
			</ul>
		</Section>
	);
}
