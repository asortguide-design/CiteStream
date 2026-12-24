import { createFileRoute } from "@tanstack/react-router";
import { getModelMeta } from "@workspace/config/models";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";
import { AddToBoard } from "@/components/add-to-board";
import {
	ChangeSentence,
	changeBasis,
	changeSubject,
	changeTask,
	changeVerdict,
	formatChangeFigure,
} from "@/components/changes/change-copy";
import { EvidenceLink, evidenceLabel } from "@/components/changes/evidence-link";
import { ALL_MODELS_VALUE, FilterBar } from "@/components/filter-bar";
import { EmptyState, LoadFailed, Pill } from "@/components/kit";
import { FilterSection, PageHeader } from "@/components/page-header";
import { Segmented } from "@/components/segmented";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useChanges } from "@/hooks/use-changes";
import { useListFilters } from "@/hooks/use-list-filters";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { dateFormatter } from "@/lib/date-formatter";
import { CHANGE_KINDS, type ChangeKind, MIN_PERIOD_ANSWERS, type PeriodChange } from "@/lib/period-changes";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { ChangesResponse } from "@/server/changes";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/changes")({
	staticData: { crumb: m.what_changed },
	validateSearch: (search: Record<string, unknown>): { kind?: ChangeKind } => ({
		kind: CHANGE_KINDS.find((kind) => kind === search.kind),
	}),
	head: pageHead({ description: m.what_changed_subtitle }),
	component: ChangesPage,
});

const KIND_LABELS: Record<ChangeKind, () => string> = {
	question: m.kind_question,
	rival: m.kind_rival,
	source: m.kind_source,
	assistant: m.kind_assistant,
	sentiment: m.sentiment,
};

const whole = (value: number) => value.toLocaleString(getLocale());

/** The days are the brand's own calendar days, so no zone should shift them. */
function formatPeriod({ from, to }: { from: string; to: string }): string {
	const format = dateFormatter({ month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
	return format.formatRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`));
}

function ComparisonBasis({ data }: { data: ChangesResponse }) {
	const notes = [
		m.compared_basis({
			count: data.comparedQuestions,
			before: whole(data.previous.answers),
			after: whole(data.current.answers),
		}),
		data.skippedQuestions > 0 && m.skipped_questions({ count: data.skippedQuestions }),
		data.changedModels.length > 0 &&
			m.changed_assistants({
				assistants: new Intl.ListFormat(getLocale()).format(
					data.changedModels.map((model) => getModelMeta(model).label),
				),
			}),
	].filter(Boolean);
	return (
		<div className="text-sm">
			<p className="font-medium">
				{m.compared_periods({ current: formatPeriod(data.current), previous: formatPeriod(data.previous) })}
			</p>
			<p className="mt-0.5 max-w-[90ch] text-pretty text-muted-foreground">{notes.join(" ")}</p>
		</div>
	);
}

function FigurePair({ change }: { change: PeriodChange }) {
	const figure = (label: string, value: number, now: boolean) => (
		<div className="w-16">
			<dt className="text-xs text-muted-foreground">{label}</dt>
			<dd className={cn("text-lg font-semibold tracking-tight", !now && "font-normal text-muted-foreground")}>
				{formatChangeFigure(change, value)}
			</dd>
		</div>
	);
	return (
		<dl className="flex gap-2">
			{figure(m.figure_before(), change.before, false)}
			{figure(m.figure_now(), change.after, true)}
		</dl>
	);
}

function ChangeRow({
	change,
	brand,
	previous,
}: {
	change: PeriodChange;
	brand: string;
	previous: ChangesResponse["previous"];
}) {
	const verdict = changeVerdict(change);
	const task = changeTask(change);
	const action = evidenceLabel(change);
	return (
		<li className="grid gap-x-6 gap-y-3 px-4 py-3.5 md:grid-cols-[minmax(0,1fr)_auto_15rem] md:items-center">
			<div className="min-w-0">
				<p className="font-medium text-pretty">
					<ChangeSentence change={change} brand={brand} />
				</p>
				<p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
					<Pill tone={verdict.tone}>{verdict.label}</Pill>
					{changeBasis(change)}
				</p>
			</div>
			<FigurePair change={change} />
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2 md:justify-end">
				<EvidenceLink
					change={change}
					previous={previous}
					label={m.see_evidence_for({ action, title: changeSubject(change) || brand })}
					className="text-sm font-medium text-primary underline-offset-4 hover:underline"
				>
					{action}
				</EvidenceLink>
				{task && <AddToBoard item={task} />}
			</div>
		</li>
	);
}

function ChangesList({
	data,
	kind,
	onKind,
	brand,
}: {
	data: ChangesResponse;
	kind?: ChangeKind;
	onKind: (kind?: ChangeKind) => void;
	brand: string;
}) {
	const counts = new Map<string, number>();
	for (const change of data.changes) counts.set(change.kind, (counts.get(change.kind) ?? 0) + 1);
	const shown = kind ? data.changes.filter((change) => change.kind === kind) : data.changes;
	return (
		<div className="space-y-3">
			<Segmented
				label={m.show_changes_about()}
				className="w-fit"
				value={kind ?? "all"}
				onChange={(next) => onKind(next === "all" ? undefined : next)}
				segments={[
					{ value: "all" as const, label: m.all(), count: data.changes.length },
					...CHANGE_KINDS.map((value) => ({ value, label: KIND_LABELS[value](), count: counts.get(value) ?? 0 })),
				]}
			/>
			{shown.length === 0 ? (
				<p className="rounded-lg border border-dashed px-4 py-6 text-sm text-muted-foreground">
					{m.nothing_of_this_kind()}
				</p>
			) : (
				<ul className="divide-y overflow-hidden rounded-lg border bg-card">
					{shown.map((change) => (
						<ChangeRow key={change.id} change={change} brand={brand} previous={data.previous} />
					))}
				</ul>
			)}
		</div>
	);
}

function ChangesPage() {
	const brandId = useBrandId();
	const { model, lookback, tags, countries, languages } = useListFilters();
	const { data: brand } = useBrand(brandId);
	const modelParam = model === ALL_MODELS_VALUE ? undefined : model;
	const { data: promptsSummary } = usePromptsSummary(brandId, { lookback, model: modelParam });
	const { data, isLoading, isPlaceholderData, error, refetch } = useChanges(brandId, {
		lookback,
		model: modelParam,
		tags,
		countries,
		languages,
	});
	const kind = Route.useSearch({ select: (search) => search.kind });
	const navigate = Route.useNavigate();

	let content: ReactNode;
	if (isLoading) {
		content = (
			<div className="space-y-4">
				<Skeleton className="h-10 w-full max-w-xl" />
				<Skeleton className="h-80 w-full" />
			</div>
		);
	} else if (!data) {
		content = error && <LoadFailed onRetry={() => refetch()} />;
	} else if (!data.enoughAnswers) {
		content = (
			<EmptyState title={m.not_enough_to_compare()}>
				{lookback === "all"
					? m.no_earlier_period()
					: m.not_enough_to_compare_detail({
							needed: MIN_PERIOD_ANSWERS,
							after: whole(data.current.answers),
							before: whole(data.previous.answers),
						})}
			</EmptyState>
		);
	} else {
		content = (
			<div
				className={cn("space-y-4 transition-opacity", isPlaceholderData && "opacity-60")}
				aria-busy={isPlaceholderData}
			>
				<ComparisonBasis data={data} />
				{data.changes.length === 0 ? (
					<EmptyState title={m.nothing_changed()}>{m.nothing_changed_much()}</EmptyState>
				) : (
					<ChangesList
						data={data}
						kind={kind}
						brand={brand?.name ?? ""}
						onKind={(next) =>
							navigate({ search: (prev) => ({ ...prev, kind: next }), replace: true, resetScroll: false })
						}
					/>
				)}
			</div>
		);
	}

	return (
		<PageHeader
			title={m.what_changed()}
			subtitle={m.what_changed_subtitle()}
			infoContent={<p>{m.what_changed_info()}</p>}
		>
			<FilterSection>
				<FilterBar
					availableTags={promptsSummary?.availableTags ?? []}
					trackedTargets={brand?.trackedTargets ?? []}
					showSearch={false}
					showModelSelector
				/>
			</FilterSection>
			{content}
		</PageHeader>
	);
}
