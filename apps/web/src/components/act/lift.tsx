import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { formatDay, formatRate } from "@/components/act/labels";
import { Marked, Meter, Section } from "@/components/kit";
import type { Lift } from "@/lib/lift";
import { m } from "@/paraglide/messages";
import type { BoardAction } from "@/server/actions-core";

type Measured = Extract<Lift, { kind: "measured" }>;

const points = (lift: Measured) => Math.abs(Math.round(lift.since * 100) - Math.round(lift.before * 100));

function directionText(lift: Measured): string {
	if (lift.direction === "level") return m.lift_level();
	return lift.direction === "up" ? m.lift_up({ points: points(lift) }) : m.lift_down({ points: points(lift) });
}

const DIRECTION_TONE = { up: "text-positive", down: "text-negative", level: "text-muted-foreground" } as const;

/** One finished action's result in a sentence. */
export function LiftStatement({ lift }: { lift: Lift }) {
	if (lift.kind === "no-prompts") return <p className="text-muted-foreground">{m.link_questions_to_measure()}</p>;
	if (lift.kind === "no-baseline") {
		return (
			<p className="text-pretty text-muted-foreground">
				{lift.since === null
					? m.no_before_figure_detail()
					: m.no_before_figure_since({ since: formatRate(lift.since), count: lift.answers })}
			</p>
		);
	}
	if (lift.kind === "too-early") {
		return (
			<p className="text-pretty text-muted-foreground">
				<span className="font-medium text-foreground">{m.too_early_to_tell()}.</span>{" "}
				{m.too_early_detail({ before: formatRate(lift.before), count: lift.answers, needed: lift.needed })}
			</p>
		);
	}
	return (
		<p className="text-pretty" title={lift.direction === "level" ? m.lift_level_help() : undefined}>
			{m.named_before_since({
				before: formatRate(lift.before),
				since: formatRate(lift.since),
				count: lift.answers,
			})}
			<span className={cn("block font-medium", DIRECTION_TONE[lift.direction])}>{directionText(lift)}</span>
		</p>
	);
}

const SHOWN_AT_FIRST = 3;

/** Newest first and never picked by result, so a drop shows as plainly as a gain. */
export function BeforeAndSince({ actions, onOpen }: { actions: BoardAction[]; onOpen: (id: string) => void }) {
	const [expanded, setExpanded] = useState(false);
	const measured = actions.flatMap((action) =>
		action.lift?.kind === "measured" ? [{ action, lift: action.lift }] : [],
	);
	if (measured.length === 0) return null;
	const shown = expanded ? measured : measured.slice(0, SHOWN_AT_FIRST);
	const hidden = measured.length - SHOWN_AT_FIRST;

	return (
		<Section flush title={m.before_and_since()} description={m.before_and_since_detail()}>
			<ul className="grid overflow-hidden border-t md:grid-cols-3">
				{shown.map(({ action, lift }) => (
					<li key={action.id} className="-mt-px -ml-px min-w-0 border-t border-l px-4 py-3">
						<p className="flex flex-wrap items-baseline gap-x-2.5">
							<span className="text-2xl font-semibold tracking-tight">
								<Marked>{formatRate(lift.since)}</Marked>
							</span>
							<span className={cn("text-sm font-medium", DIRECTION_TONE[lift.direction])}>{directionText(lift)}</span>
						</p>
						<div className="mt-2 grid gap-1">
							<Meter value={lift.before} />
							<Meter value={lift.since} marked />
						</div>
						<p className="mt-1.5 text-xs text-muted-foreground">
							{m.before_since_answers({ before: formatRate(lift.before), sinceCount: lift.answers })}
						</p>
						<button
							type="button"
							onClick={() => onOpen(action.id)}
							className="mt-1.5 line-clamp-2 text-left text-sm font-medium text-pretty hover:underline"
						>
							{action.title}
						</button>
						{action.completedAt && (
							<p className="mt-0.5 text-xs text-muted-foreground">
								{m.done_on_date({ date: formatDay(action.completedAt) })}
							</p>
						)}
					</li>
				))}
			</ul>
			{hidden > 0 && (
				<div className="border-t px-2 py-1">
					<Button variant="ghost" size="sm" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
						{expanded ? m.show_fewer() : m.show_more_count({ count: hidden })}
					</Button>
				</div>
			)}
		</Section>
	);
}
