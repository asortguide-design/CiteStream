import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useBrandParams } from "@/hooks/use-route-params";
import { formatCustomLookback } from "@/lib/lookback";
import type { PeriodChange } from "@/lib/period-changes";
import { m } from "@/paraglide/messages";

export function evidenceLabel(change: PeriodChange): string {
	if (change.kind === "source") return m.see_citations();
	if (change.kind === "question") return m.see_question();
	return change.kind === "sentiment" && !change.promptId ? m.see_sentiment() : m.see_answers();
}

/** To the answers or citations a change was counted from, keeping the filters it was counted under. */
export function EvidenceLink({
	change,
	previous,
	className,
	label,
	children,
}: {
	change: PeriodChange;
	previous: { from: string; to: string };
	className?: string;
	label?: string;
	children: ReactNode;
}) {
	const params = useBrandParams();
	const shared = { params, className, "aria-label": label };
	if (change.promptId) {
		return (
			<Link
				{...shared}
				to="/app/org/$org/brand/$brand/prompts/$promptId"
				params={{ ...params, promptId: change.promptId }}
				search={(prev) => ({
					model: prev.model,
					lookback: prev.lookback,
					tab: change.kind === "sentiment" ? ("responses" as const) : ("mentions" as const),
				})}
			>
				{children}
			</Link>
		);
	}
	if (change.kind === "source") {
		// A source that dropped out is only on the citations page for the period that still had it.
		const gone = change.after === 0;
		return (
			<Link
				{...shared}
				to="/app/org/$org/brand/$brand/citations"
				search={(prev) => ({ ...prev, lookback: gone ? formatCustomLookback(previous) : prev.lookback })}
			>
				{children}
			</Link>
		);
	}
	if (change.kind === "sentiment") {
		return (
			<Link {...shared} to="/app/org/$org/brand/$brand/sentiment" search={(prev) => prev}>
				{children}
			</Link>
		);
	}
	const narrowed = change.kind === "rival" ? { q: change.subject } : { model: change.subject };
	return (
		<Link {...shared} to="/app/org/$org/brand/$brand/responses" search={(prev) => ({ ...prev, ...narrowed })}>
			{children}
		</Link>
	);
}
