import { Link } from "@tanstack/react-router";
import { Pill, type Tone } from "@/components/kit";
import { MeasureBody, MeasureChange, MeasureGrid, MeasureInfo, TrendLine } from "@/components/overview/measure-tile";
import { useBrandParams } from "@/hooks/use-route-params";
import { brandRank, LANDSCAPE_METRICS, type LandscapeMetric, lowerIsBetter } from "@/lib/landscape";
import { type Grade, METRIC_META } from "@/lib/overview-metrics";
import { m } from "@/paraglide/messages";
import type { DashboardSummaryResponse, OverviewCard } from "@/server/dashboard";

const GRADES: Record<Grade, { tone: Tone; label: () => string }> = {
	good: { tone: "positive", label: m.good },
	fair: { tone: "neutral", label: m.fair },
	poor: { tone: "caution", label: m.poor },
};

function Measure({
	metric,
	card,
	rank,
	loading,
	model,
}: {
	metric: LandscapeMetric;
	card?: OverviewCard;
	rank: number;
	loading: boolean;
	model?: string;
}) {
	const meta = METRIC_META[metric];
	const params = useBrandParams();
	const value = card?.value ?? null;
	const change = card?.change ?? null;
	const grade = value === null ? null : GRADES[meta.grade(value, rank)];
	return (
		<div className="relative min-w-0 bg-card">
			<Link
				to={meta.page}
				params={params}
				search={model ? { model } : undefined}
				aria-label={m.label_view_details({ label: meta.label })}
				// Recharts forces an arrow cursor, which would make the line look unclickable.
				className="group block h-full px-4 pt-3 pb-2 hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&_*]:cursor-pointer!"
			>
				<MeasureBody
					label={meta.label}
					value={value === null ? null : meta.format(value)}
					loading={loading}
					beside={
						<>
							{change !== null && Math.abs(change) >= 0.005 && (
								<MeasureChange change={change} text={meta.formatChange(change)} lowerIsBetter={lowerIsBetter(metric)} />
							)}
							{grade && (
								<Pill tone={grade.tone} className="self-center">
									{grade.label()}
								</Pill>
							)}
						</>
					}
				>
					{card && value !== null && (
						<TrendLine series={card.series} format={meta.format} lowerIsBetter={lowerIsBetter(metric)} />
					)}
				</MeasureBody>
			</Link>
			{/* Beside the link rather than in it: a button can't sit inside a link. */}
			<MeasureInfo title={meta.label}>{meta.info}</MeasureInfo>
		</div>
	);
}

/** The four measures in one ruled row, each leading to its page, narrowed to `model` when there is one. */
export function MeasureRow({
	summary,
	loading,
	model,
}: {
	summary?: DashboardSummaryResponse;
	loading: boolean;
	model?: string;
}) {
	return (
		<MeasureGrid>
			{LANDSCAPE_METRICS.map((metric) => (
				<Measure
					key={metric}
					metric={metric}
					card={summary?.cards[metric]}
					rank={summary ? brandRank(summary.landscape, metric) : 0}
					loading={loading}
					model={model}
				/>
			))}
		</MeasureGrid>
	);
}
