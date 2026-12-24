import { IconNotebook } from "@tabler/icons-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import { type ReactNode, useMemo, useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { EmptyState, FigureRow, LoadFailed, Section } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { Segmented } from "@/components/segmented";
import { FindingRow } from "@/components/trust/finding-row";
import { formatDay, formatTime } from "@/components/trust/format";
import { useCheckAnswers, useFactCheck } from "@/hooks/use-facts";
import { useBrandParams } from "@/hooks/use-route-params";
import { estimateCalls, FACT_CHECK_DAYS, FINDING_STATUSES, type FindingStatus, groupFindings } from "@/lib/fact-check";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { FactCheckOutcome, FactCheckState } from "@/server/fact-check";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/fact-check")({
	staticData: { crumb: m.fact_check },
	head: pageHead({ description: m.fact_check_subtitle }),
	component: FactCheckPage,
});

const STATUS_LABELS: Record<FindingStatus, () => string> = {
	open: m.to_review,
	confirmed: m.confirmed_wrong,
	dismissed: m.dismissed,
};

const NONE_IN_STATUS: Record<FindingStatus, () => string> = {
	open: m.nothing_to_review,
	confirmed: m.nothing_confirmed,
	dismissed: m.nothing_dismissed,
};

function outcomeText({ checked, found, failed }: FactCheckOutcome): string {
	const result = found > 0 ? m.count_conflicts_found({ count: found }) : m.no_conflicts_found();
	const parts = [m.count_answers_checked({ count: checked }), result];
	if (failed > 0) parts.push(m.count_answers_failed({ count: failed }));
	return parts.join(" ");
}

function NextCheck({ state }: { state: FactCheckState }) {
	const { mutate: check, isPending, error, data: outcome } = useCheckAnswers();
	const errorMessage = useWriteErrorMessage();
	const { answers, calls } = estimateCalls(state.remaining);
	const nothingLeft = state.remaining === 0;

	return (
		<Section>
			<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
				<div className="min-w-0 flex-1 basis-72 text-sm">
					<p className="font-medium">
						{nothingLeft ? m.every_answer_is_checked() : m.next_check_reads({ count: answers })}
					</p>
					<p className="mt-0.5 text-pretty text-muted-foreground">
						{nothingLeft ? m.every_answer_is_checked_detail() : m.next_check_costs({ count: calls })}
					</p>
				</div>
				<Button onClick={() => check()} disabled={isPending || nothingLeft}>
					{isPending && <Spinner className="size-3.5" />}
					{isPending ? m.checking_answers() : m.check_answers()}
				</Button>
			</div>
			<p role="status" className="mt-3 text-sm empty:hidden">
				{outcome && !isPending && outcomeText(outcome)}
			</p>
			{error && (
				<div className="mt-3">
					<FormError message={errorMessage(error, m.couldnt_check_answers())} />
				</div>
			)}
		</Section>
	);
}

function Findings({ state }: { state: FactCheckState }) {
	const [status, setStatus] = useState<FindingStatus>("open");
	const groups = useMemo(() => groupFindings(state.findings), [state.findings]);
	const shown = groups.filter((group) => group.status === status);
	return (
		<Section
			title={m.answers_that_disagree()}
			description={m.answers_that_disagree_detail()}
			actions={
				<Segmented
					label={m.show_findings()}
					value={status}
					onChange={setStatus}
					segments={FINDING_STATUSES.map((value) => ({
						value,
						label: STATUS_LABELS[value](),
						count: groups.filter((group) => group.status === value).length,
					}))}
				/>
			}
			flush
		>
			{shown.length === 0 ? (
				<p className="border-t px-4 py-6 text-sm text-muted-foreground">
					{state.checked === 0 && status === "open" ? m.no_answers_checked_yet() : NONE_IN_STATUS[status]()}
				</p>
			) : (
				<ul className="divide-y border-t">
					{shown.map((group) => (
						<FindingRow key={group.key} group={group} />
					))}
				</ul>
			)}
		</Section>
	);
}

function Results({ state }: { state: FactCheckState }) {
	const open = groupFindings(state.findings).filter((group) => group.status === "open").length;
	return (
		<div className="space-y-5">
			<FigureRow
				figures={[
					{
						label: m.answers_read(),
						value: state.checked,
						note: m.of_total_naming_you({ total: state.checked + state.remaining, days: FACT_CHECK_DAYS }),
					},
					{ label: m.left_to_check(), value: state.remaining, note: m.new_answers_join() },
					{ label: m.to_review(), value: open, note: m.same_claims_counted_once() },
					{
						label: m.last_checked(),
						value: state.lastCheckedAt ? formatDay(state.lastCheckedAt) : m.never(),
						note: state.lastCheckedAt ? formatTime(state.lastCheckedAt) : undefined,
					},
				]}
			/>
			<NextCheck state={state} />
			<Findings state={state} />
		</div>
	);
}

function FactCheckPage() {
	const params = useBrandParams();
	const { data: state, isError, refetch } = useFactCheck();

	let body: ReactNode = (
		<div className="space-y-5" aria-busy="true">
			<Skeleton className="h-24" />
			<Skeleton className="h-80" />
		</div>
	);
	if (isError) body = <LoadFailed onRetry={() => refetch()} />;
	else if (state?.facts === 0) {
		body = (
			<EmptyState
				icon={IconNotebook}
				title={m.no_facts_to_check_against()}
				action={
					<Link to="/app/org/$org/brand/$brand/settings/knowledge" params={params} className={buttonVariants()}>
						{m.add_facts()}
					</Link>
				}
			>
				{m.no_facts_to_check_against_detail()}
			</EmptyState>
		);
	} else if (state) body = <Results state={state} />;

	return (
		<PageHeader
			title={m.fact_check()}
			subtitle={m.fact_check_subtitle()}
			actions={
				state &&
				state.facts > 0 && (
					<Link
						to="/app/org/$org/brand/$brand/settings/knowledge"
						params={params}
						className={buttonVariants({ variant: "outline" })}
					>
						{m.edit_count_facts({ count: state.facts })}
					</Link>
				)
			}
		>
			{body}
		</PageHeader>
	);
}
