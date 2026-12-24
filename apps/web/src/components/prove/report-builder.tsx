import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import { Textarea } from "@workspace/ui/components/textarea";
import { useState } from "react";
import { LoadFailed } from "@/components/kit";
import { emptySections, ReportView } from "@/components/prove/report-view";
import { WriteErrorMessage } from "@/components/write-error-message";
import { useAppName } from "@/hooks/use-app-name";
import { type ReportDraft, useReportPreview, useShareReport } from "@/hooks/use-shared-reports";
import { periodDays, REPORT_SECTIONS, type ReportSection } from "@/lib/report-snapshot";
import { calendarDayInTimezone, shiftDateStr } from "@/lib/timezone-utils";
import { browserTimezone } from "@/lib/viewer-timezone";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";

const PERIODS = ["7", "30", "90", "custom"] as const;
type Period = (typeof PERIODS)[number];

const periodLabels = (): Record<Period, string> => ({
	"7": m.last_7_days(),
	"30": m.last_30_days(),
	"90": m.last_90_days(),
	custom: m.own_dates(),
});

const EXPIRIES = ["never", "7", "30", "90"] as const;
type Expiry = (typeof EXPIRIES)[number];

const expiryLabels = (): Record<Expiry, string> => ({
	never: m.doesnt_expire(),
	"7": m.expires_after_days({ days: 7 }),
	"30": m.expires_after_days({ days: 30 }),
	"90": m.expires_after_days({ days: 90 }),
});

const SECTION_LABELS: Record<ReportSection, () => string> = {
	trend: m.trend_over_time,
	rivals: m.next_to_rivals,
	assistants: m.by_assistant,
	questions: m.best_and_weakest_questions,
	sources: m.most_cited_sources,
	actions: m.work_finished,
	value: m.value_estimate,
};

function periodProblem(from: string, to: string, today: string): string | null {
	if (!from || !to) return m.pick_both_dates();
	if (from > to) return m.start_after_end();
	if (to > today) return m.date_in_the_future();
	return periodDays(from, to) > 366 ? m.period_too_long() : null;
}

function PeriodFields({
	from,
	to,
	today,
	onChange,
}: {
	from: string;
	to: string;
	today: string;
	onChange: (from: string, to: string) => void;
}) {
	const [period, setPeriod] = useState<Period>("30");
	const labels = periodLabels();
	return (
		<div className="space-y-2">
			<Label htmlFor="report-period">{m.period()}</Label>
			<Select
				items={labels}
				value={period}
				onValueChange={(value) => {
					const next = value as Period;
					setPeriod(next);
					if (next !== "custom") onChange(shiftDateStr(today, { days: 1 - Number(next) }), today);
				}}
			>
				<SelectTrigger id="report-period" className="w-full">
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{PERIODS.map((value) => (
						<SelectItem key={value} value={value}>
							{labels[value]}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			{period === "custom" && (
				<div className="grid grid-cols-2 gap-2">
					<div className="space-y-1">
						<Label htmlFor="report-from" className="text-xs font-normal">
							{m.first_day()}
						</Label>
						<Input
							id="report-from"
							type="date"
							max={today}
							value={from}
							onChange={(e) => onChange(e.target.value, to)}
						/>
					</div>
					<div className="space-y-1">
						<Label htmlFor="report-to" className="text-xs font-normal">
							{m.last_day()}
						</Label>
						<Input id="report-to" type="date" max={today} value={to} onChange={(e) => onChange(from, e.target.value)} />
					</div>
				</div>
			)}
		</div>
	);
}

function SectionFields({
	sections,
	onChange,
}: {
	sections: ReportSection[];
	onChange: (sections: ReportSection[]) => void;
}) {
	return (
		<fieldset className="space-y-2.5">
			<legend className="mb-2 text-sm font-medium">{m.what_to_include()}</legend>
			{REPORT_SECTIONS.map((section) => (
				<Label key={section} className="font-normal">
					<Checkbox
						checked={sections.includes(section)}
						onCheckedChange={(checked) =>
							onChange(REPORT_SECTIONS.filter((s) => (s === section ? checked : sections.includes(s))))
						}
					/>
					{SECTION_LABELS[section]()}
				</Label>
			))}
		</fieldset>
	);
}

function Preview({ draft, problem }: { draft: ReportDraft; problem: string | null }) {
	const appName = useAppName();
	const { from, to, sections } = draft;
	const preview = useReportPreview({ from, to, sections }, problem === null);
	if (problem) return <p className="text-sm text-muted-foreground">{problem}</p>;
	if (preview.isError) return <LoadFailed onRetry={() => preview.refetch()} />;
	if (!preview.data) {
		return (
			<div className="space-y-5" role="status" aria-label={m.loading()}>
				<Skeleton className="h-9 w-2/3" />
				<Skeleton className="h-20 w-full" />
				<Skeleton className="h-48 w-full" />
			</div>
		);
	}
	const empty = emptySections(preview.data, sections);
	return (
		<>
			{empty.length > 0 && (
				<p className="mb-6 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
					{m.nothing_to_show_for({
						sections: empty.map((section) => SECTION_LABELS[section]()).join(", "),
					})}
				</p>
			)}
			<ReportView
				report={{ ...preview.data, title: draft.title.trim() || m.untitled_report(), note: draft.note.trim() }}
				madeWith={appName}
				className={preview.isPlaceholderData ? "opacity-60 transition-opacity" : undefined}
			/>
		</>
	);
}

export function ReportBuilder({
	brandName,
	onShared,
	onCancel,
}: {
	brandName: string;
	onShared: (token: string) => void;
	onCancel: () => void;
}) {
	const [today] = useState(() => calendarDayInTimezone(browserTimezone()));
	const [draft, setDraft] = useState<ReportDraft>(() => ({
		title: m.how_ai_talks_about_brand({ brandName }),
		note: "",
		from: shiftDateStr(today, { days: -29 }),
		to: today,
		sections: REPORT_SECTIONS.filter((section) => section !== "value"),
	}));
	const [expiry, setExpiry] = useState<Expiry>("never");
	const share = useShareReport();
	const writeError = useWriteErrorMessage();
	const problem = periodProblem(draft.from, draft.to, today);
	const set = (change: Partial<ReportDraft>) => setDraft((current) => ({ ...current, ...change }));

	const submit = () =>
		share.mutate(
			{ ...draft, expiresInDays: expiry === "never" ? null : (Number(expiry) as 7 | 30 | 90) },
			{ onSuccess: ({ token }) => onShared(token) },
		);

	return (
		<div className="grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
			<form
				className="space-y-5 lg:sticky lg:top-4"
				onSubmit={(e) => {
					e.preventDefault();
					submit();
				}}
			>
				<div className="space-y-2">
					<Label htmlFor="report-title">{m.report_title()}</Label>
					<Input
						id="report-title"
						required
						maxLength={120}
						value={draft.title}
						onChange={(e) => set({ title: e.target.value })}
					/>
				</div>
				<PeriodFields from={draft.from} to={draft.to} today={today} onChange={(from, to) => set({ from, to })} />
				<SectionFields sections={draft.sections} onChange={(sections) => set({ sections })} />
				<div className="space-y-2">
					<Label htmlFor="report-note">{m.note_optional()}</Label>
					<Textarea
						id="report-note"
						rows={3}
						maxLength={2000}
						placeholder={m.note_placeholder()}
						value={draft.note}
						onChange={(e) => set({ note: e.target.value })}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="report-expiry">{m.link_lifetime()}</Label>
					<Select items={expiryLabels()} value={expiry} onValueChange={(value) => setExpiry(value as Expiry)}>
						<SelectTrigger id="report-expiry" className="w-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{EXPIRIES.map((value) => (
								<SelectItem key={value} value={value}>
									{expiryLabels()[value]}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				{share.isError && (
					<p role="alert" className="text-sm text-negative">
						<WriteErrorMessage message={writeError(share.error, m.that_didnt_work())} />
					</p>
				)}
				<div className="flex gap-2">
					<Button type="submit" disabled={share.isPending || problem !== null || !draft.title.trim()}>
						{share.isPending && <Spinner />}
						{m.create_link()}
					</Button>
					<Button type="button" variant="outline" onClick={onCancel} disabled={share.isPending}>
						{m.cancel()}
					</Button>
				</div>
				<p className="text-xs text-pretty text-muted-foreground">{m.link_shows_these_figures()}</p>
			</form>
			<div className="min-w-0 rounded-lg border bg-card p-5 sm:p-8" aria-live="polite">
				<Preview draft={draft} problem={problem} />
			</div>
		</div>
	);
}
