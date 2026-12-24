import { cn } from "@workspace/ui/lib/utils";
import { formatShortDate } from "@/lib/chart-utils";
import { m } from "@/paraglide/messages";

export interface TrendPoint {
	from: string;
	to: string;
	rate: number | null;
}

const percent = (value: number) => `${Math.round(value * 100)}%`;

function axisTop(points: TrendPoint[]): number {
	const highest = Math.max(0, ...points.map((point) => point.rate ?? 0));
	return [0.1, 0.2, 0.4, 0.6, 0.8].find((top) => highest <= top) ?? 1;
}

interface Placed {
	x: number;
	y: number;
	point: TrendPoint;
}

/** Runs of neighbouring points, so a stretch with no answers is a gap and not a line across it. */
function segments(points: TrendPoint[], top: number): Placed[][] {
	const runs: Placed[][] = [[]];
	points.forEach((point, index) => {
		if (point.rate === null) {
			runs.push([]);
			return;
		}
		const x = points.length > 1 ? (index / (points.length - 1)) * 100 : 50;
		runs[runs.length - 1].push({ x, y: 100 - (point.rate / top) * 100, point });
	});
	return runs.filter((run) => run.length > 0);
}

/**
 * The brand's rate as ink over a highlighter stroke. Plain SVG that stretches with its box, so it is
 * there without JavaScript, on paper and at any width.
 */
export function TrendLine({ points, className }: { points: TrendPoint[]; className?: string }) {
	const top = axisTop(points);
	const runs = segments(points, top);
	const placed = runs.flat();
	const first = placed[0];
	const last = placed.at(-1);
	if (!first || !last) return null;

	return (
		<figure
			className={cn("min-w-0", className)}
			role="img"
			aria-label={m.trend_from_to({
				first: percent(first.point.rate ?? 0),
				firstDay: formatShortDate(first.point.from),
				last: percent(last.point.rate ?? 0),
				lastDay: formatShortDate(last.point.to),
			})}
		>
			<div className="flex gap-2">
				<div className="relative h-36 w-8 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
					{[0, 0.5, 1].map((share) => (
						<span key={share} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - share) * 100}%` }}>
							{percent(top * share)}
						</span>
					))}
				</div>
				<div className="relative h-36 min-w-0 flex-1">
					{[0, 50, 100].map((y) => (
						<span key={y} className="absolute inset-x-0 border-t" style={{ top: `${y}%` }} />
					))}
					<svg
						viewBox="0 0 100 100"
						preserveAspectRatio="none"
						className="absolute inset-0 size-full overflow-visible"
						aria-hidden="true"
					>
						{(["marker", "ink"] as const).map((pen) =>
							runs.map((run) => (
								<polyline
									key={`${pen}-${run[0].point.from}`}
									points={run.map(({ x, y }) => `${x},${y}`).join(" ")}
									fill="none"
									stroke={pen === "marker" ? "var(--marker)" : "var(--foreground)"}
									strokeWidth={pen === "marker" ? 11 : 2}
									strokeLinejoin="round"
									strokeLinecap={pen === "marker" ? "butt" : "round"}
									vectorEffect="non-scaling-stroke"
								/>
							)),
						)}
					</svg>
					{placed.map(({ x, y, point }) => (
						<span
							key={point.from}
							className="absolute size-1.5 -translate-1/2 rounded-full bg-foreground"
							style={{ left: `${x}%`, top: `${y}%` }}
						/>
					))}
				</div>
			</div>
			<div className="mt-3 ml-10 flex justify-between text-xs text-muted-foreground">
				<span>{formatShortDate(points[0].from)}</span>
				<span>{formatShortDate(points[points.length - 1].to)}</span>
			</div>
		</figure>
	);
}
