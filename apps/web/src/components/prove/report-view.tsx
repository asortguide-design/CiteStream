import type { ReportLook } from "@workspace/lib/agency/look";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";
import { AgencyMark } from "@/components/agency/agency-mark";
import { Marked, Meter } from "@/components/kit";
import { TrendLine } from "@/components/prove/trend-line";
import { RichMessage } from "@/components/rich-message";
import { formatLongDate } from "@/lib/chart-utils";
import { dateFormatter } from "@/lib/date-formatter";
import { formatMoney } from "@/lib/money";
import {
	FEW_ANSWERS,
	periodDays,
	pointChange,
	type ReportSnapshot,
	rateOf,
	type ReportSection as SectionName,
} from "@/lib/report-snapshot";
import { m } from "@/paraglide/messages";

const percent = (rate: number) => `${Math.round(rate * 100)}%`;

export function reportPeriod(from: string, to: string): string {
	const sameYear = from.slice(0, 4) === to.slice(0, 4);
	if (from === to) return formatLongDate(from);
	const first = sameYear
		? dateFormatter({ month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${from}T00:00:00Z`))
		: formatLongDate(from);
	return m.period_from_to({ from: first, to: formatLongDate(to) });
}

function Part({
	title,
	note,
	children,
	whole,
}: {
	title: string;
	note?: ReactNode;
	children: ReactNode;
	whole?: boolean;
}) {
	return (
		<section className={cn("border-t pt-6", whole && "break-inside-avoid")}>
			<h2 className="break-after-avoid text-lg font-semibold">{title}</h2>
			{note && <p className="mt-1 max-w-[65ch] break-after-avoid text-sm text-pretty text-muted-foreground">{note}</p>}
			<div className="mt-4">{children}</div>
		</section>
	);
}

function Change({ points }: { points: number }) {
	if (points === 0) return <span className="text-muted-foreground">{m.no_change()}</span>;
	return (
		<span className={points > 0 ? "text-positive" : "text-negative"}>
			{points > 0 ? m.up_count_points({ count: points }) : m.down_count_points({ count: -points })}
		</span>
	);
}

function changeSentence(report: ReportSnapshot, rate: number): string {
	const { previous } = report.headline;
	const before = previous ? rateOf(previous) : null;
	if (!previous || before === null) return m.nothing_earlier_to_compare();
	const days = periodDays(previous.from, previous.to);
	if (previous.runs < FEW_ANSWERS) return m.too_few_earlier_answers({ days });
	const points = pointChange(rate, before);
	if (points === 0) return m.same_as_days_before({ days });
	return points > 0
		? m.points_more_than_before({ count: points, days })
		: m.points_fewer_than_before({ count: -points, days });
}

function rivalSentence(report: ReportSnapshot): string | null {
	const rivals = report.rivals?.filter((row) => !row.isBrand) ?? [];
	if (!report.rivals || rivals.length === 0) return null;
	const place = report.rivals.findIndex((row) => row.isBrand);
	if (place === 0) return m.no_rival_named_more();
	const leader = report.rivals[0];
	return m.rivals_named_more({ count: place, leader: leader.name, rate: percent(leader.rate) });
}

function Summary({ report }: { report: ReportSnapshot }) {
	const { runs, mentions } = report.headline;
	const rate = rateOf(report.headline);
	if (rate === null) return <p className="text-lg text-pretty">{m.report_has_no_answers()}</p>;
	const lines = [
		changeSentence(report, rate),
		rivalSentence(report),
		report.actions?.length ? m.count_pieces_of_work_finished({ count: report.actions.length }) : null,
	].filter((line) => line !== null);
	return (
		<>
			<p className="max-w-[60ch] text-lg leading-relaxed text-pretty">
				<RichMessage
					message={m.assistants_named_brand_in}
					inputs={{ brand: report.brand, rate: percent(rate), count: runs }}
					tags={{ brand: (children) => <Marked>{children}</Marked> }}
				/>{" "}
				{lines.join(" ")}
			</p>
			{runs < FEW_ANSWERS && (
				<p className="mt-3 max-w-[65ch] rounded-md bg-caution-soft px-3 py-2 text-sm text-caution">
					{m.only_few_answers({ count: runs, mentions })}
				</p>
			)}
		</>
	);
}

function Headline({ report }: { report: ReportSnapshot }) {
	const rate = rateOf(report.headline);
	if (rate === null) return null;
	const { previous, runs, mentions, questions } = report.headline;
	const before = previous && previous.runs >= FEW_ANSWERS ? rateOf(previous) : null;
	const hasTrend = (report.trend ?? []).some((step) => step.rate !== null);
	return (
		<div className="grid items-start gap-x-10 gap-y-6 border-t pt-6 break-inside-avoid sm:grid-cols-[13rem_1fr]">
			<div>
				<h2 className="text-lg font-semibold">{m.mention_rate()}</h2>
				<p className="mt-2 text-5xl font-semibold tracking-tight">
					<Marked>{percent(rate)}</Marked>
				</p>
				{before !== null && (
					<p className="mt-2 text-sm">
						<Change points={pointChange(rate, before)} />{" "}
						<span className="text-muted-foreground">{m.from_rate_before({ rate: percent(before) })}</span>
					</p>
				)}
				<p className="mt-2 text-sm text-pretty text-muted-foreground">
					{m.named_in_of_answers({ mentions, count: runs })} {m.across_count_questions({ count: questions })}
				</p>
			</div>
			{hasTrend && report.trend && <TrendLine points={report.trend} className="pt-2" />}
		</div>
	);
}

function Rivals({ rows }: { rows: NonNullable<ReportSnapshot["rivals"]> }) {
	return (
		<Part title={m.next_to_rivals()} note={m.next_to_rivals_note()} whole>
			<ol className="divide-y">
				{rows.map((row) => (
					<li
						key={row.name}
						className="grid grid-cols-[minmax(0,9rem)_1fr_3rem] items-center gap-3 py-2.5 text-sm sm:grid-cols-[minmax(0,13rem)_1fr_3rem]"
					>
						<span className={cn("truncate", row.isBrand && "font-semibold")}>
							{row.isBrand ? <Marked>{row.name}</Marked> : row.name}
						</span>
						<Meter value={row.rate} marked={row.isBrand} className="h-2.5" />
						<span className="text-right font-medium tabular-nums">{percent(row.rate)}</span>
					</li>
				))}
			</ol>
		</Part>
	);
}

function Assistants({ rows }: { rows: NonNullable<ReportSnapshot["assistants"]> }) {
	return (
		<Part title={m.by_assistant()} note={m.by_assistant_note()} whole>
			<table className="w-full text-sm">
				<thead className="text-left text-muted-foreground">
					<tr className="border-b">
						<th className="py-2 pr-3 font-medium">{m.assistant()}</th>
						<th className="py-2 pr-3 text-right font-medium">{m.mention_rate()}</th>
						<th className="py-2 pr-3 text-right font-medium">{m.change()}</th>
						<th className="py-2 text-right font-medium max-sm:hidden">{m.answers_checked()}</th>
					</tr>
				</thead>
				<tbody className="divide-y">
					{rows.map((row) => (
						<tr key={row.name}>
							<td className="py-2.5 pr-3 font-medium">{row.name}</td>
							<td className="py-2.5 pr-3 text-right font-medium tabular-nums">{percent(row.rate)}</td>
							<td className="py-2.5 pr-3 text-right whitespace-nowrap">
								{row.previous === null ? (
									<span className="text-muted-foreground">{m.not_measured_before()}</span>
								) : (
									<Change points={pointChange(row.rate, row.previous)} />
								)}
							</td>
							<td className="py-2.5 text-right text-muted-foreground tabular-nums max-sm:hidden">{row.runs}</td>
						</tr>
					))}
				</tbody>
			</table>
		</Part>
	);
}

type Question = NonNullable<ReportSnapshot["questions"]>["best"][number];

function QuestionList({ title, rows, showRival }: { title: string; rows: Question[]; showRival?: boolean }) {
	return (
		<div className="min-w-0">
			<h3 className="break-after-avoid text-sm font-semibold">{title}</h3>
			<ul className="mt-1 divide-y">
				{rows.map((row) => (
					<li key={row.text} className="flex items-baseline justify-between gap-4 py-2.5 text-sm break-inside-avoid">
						<span className="min-w-0 text-pretty">
							{row.text}
							{showRival && row.rival && row.rival.rate > row.rate && (
								<span className="mt-0.5 block text-xs text-muted-foreground">
									{m.rival_named_in({ rival: row.rival.name, rate: percent(row.rival.rate) })}
								</span>
							)}
						</span>
						<span className="font-medium tabular-nums">{percent(row.rate)}</span>
					</li>
				))}
			</ul>
		</div>
	);
}

function Questions({ sides }: { sides: NonNullable<ReportSnapshot["questions"]> }) {
	return (
		<Part title={m.best_and_weakest_questions()} note={m.best_and_weakest_note()}>
			<div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
				{sides.best.length > 0 && <QuestionList title={m.named_most_often()} rows={sides.best} />}
				{sides.weakest.length > 0 && <QuestionList title={m.named_least_often()} rows={sides.weakest} showRival />}
			</div>
		</Part>
	);
}

function Sources({ rows, brand }: { rows: NonNullable<ReportSnapshot["sources"]>; brand: string }) {
	return (
		<Part title={m.where_answers_come_from()} note={m.where_answers_come_from_note()} whole>
			<ol className="divide-y text-sm">
				{rows.map((row) => (
					<li key={row.domain} className="flex items-baseline justify-between gap-4 py-2.5">
						<span className="min-w-0 break-words">
							{row.owner === "brand" ? <Marked>{row.domain}</Marked> : row.domain}
							{row.owner !== "other" && (
								<span className="ml-2 text-xs text-muted-foreground">
									{row.owner === "brand" ? m.brands_own_site({ brand }) : m.a_rivals_site()}
								</span>
							)}
						</span>
						<span className="shrink-0 text-right">
							<span className="font-medium tabular-nums">{percent(row.share)}</span>{" "}
							<span className="text-muted-foreground max-sm:hidden">{m.count_citations({ count: row.citations })}</span>
						</span>
					</li>
				))}
			</ol>
		</Part>
	);
}

function Actions({ rows }: { rows: NonNullable<ReportSnapshot["actions"]> }) {
	return (
		<Part title={m.work_finished()} note={m.work_finished_note()}>
			<ul className="divide-y text-sm">
				{rows.map((row) => (
					<li
						key={`${row.finished}-${row.title}`}
						className="grid gap-x-6 gap-y-1 py-3 break-inside-avoid sm:grid-cols-[1fr_15rem]"
					>
						<span className="min-w-0">
							<span className="font-medium">{row.title}</span>
							<span className="mt-0.5 block text-xs text-muted-foreground">
								{m.finished_on({ date: formatLongDate(row.finished) })}
							</span>
						</span>
						<span className="sm:text-right">
							{row.before && row.after ? (
								<>
									{m.before_and_after({ before: percent(row.before.rate), after: percent(row.after.rate) })}{" "}
									<span className="block text-xs">
										<Change points={pointChange(row.after.rate, row.before.rate)} />
									</span>
								</>
							) : (
								<span className="text-muted-foreground">{m.not_enough_answers_to_compare()}</span>
							)}
						</span>
					</li>
				))}
			</ul>
		</Part>
	);
}

function ValueEstimate({ value }: { value: NonNullable<ReportSnapshot["value"]> }) {
	return (
		<Part title={m.what_it_may_be_worth()} note={m.value_is_estimate_note()} whole>
			<dl className="grid gap-6 sm:grid-cols-2">
				<div>
					<dt className="text-sm text-muted-foreground">{m.estimated_worth_now()}</dt>
					<dd className="mt-1 text-2xl font-semibold tracking-tight">
						{m.about_amount_a_month({ amount: formatMoney(value.worth, value.currency, { whole: true }) })}
					</dd>
				</div>
				<div>
					<dt className="text-sm text-muted-foreground">{m.estimated_still_on_table()}</dt>
					<dd className="mt-1 text-2xl font-semibold tracking-tight">
						{m.about_amount_a_month({ amount: formatMoney(value.missed, value.currency, { whole: true }) })}
					</dd>
				</div>
			</dl>
			<p className="mt-3 max-w-[65ch] text-sm text-pretty text-muted-foreground">
				{m.value_rests_on({ count: value.valued, clickRate: `${Number((value.clickRate * 100).toFixed(2))}%` })}
				{value.estimated > 0 && ` ${m.value_partly_ai_estimates({ count: value.estimated })}`}
				{value.notValued > 0 && ` ${m.questions_not_valued({ count: value.notValued })}`}
			</p>
		</Part>
	);
}

/** Asked-for sections the period has nothing for. The report leaves them out, so the preview has to say so. */
export function emptySections(report: ReportSnapshot, asked: SectionName[]): SectionName[] {
	const filled: Record<SectionName, boolean> = {
		trend: (report.trend ?? []).some((step) => step.rate !== null),
		rivals: (report.rivals ?? []).some((row) => !row.isBrand),
		assistants: (report.assistants ?? []).length > 0,
		questions: (report.questions?.best.length ?? 0) + (report.questions?.weakest.length ?? 0) > 0,
		sources: (report.sources ?? []).length > 0,
		actions: (report.actions ?? []).length > 0,
		value: report.value !== null,
	};
	return asked.filter((section) => !filled[section]);
}

export function ReportView({
	report,
	madeWith,
	look,
	checkUrl,
	className,
}: {
	report: ReportSnapshot;
	madeWith: string;
	/** The agency's own name and logo, when it has set them. */
	look?: ReportLook | null;
	/** Address of the free AI Check, when readers of a shared report may use it. */
	checkUrl?: string;
	className?: string;
}) {
	const missing = new Set(emptySections(report, ["rivals", "assistants", "questions", "sources", "actions", "value"]));
	return (
		<article className={cn("space-y-8 bg-background text-foreground", className)}>
			<header>
				{/* The bar above the report isn't printed, so on paper the logo goes here. */}
				{look && <AgencyMark look={look} className="mb-6 hidden print:flex" />}
				<p className="text-sm text-muted-foreground">
					{report.brand}, {reportPeriod(report.from, report.to)}
				</p>
				<h1 className="mt-1 text-3xl font-bold tracking-tight text-balance break-words">{report.title}</h1>
				<div className="mt-5">
					<Summary report={report} />
				</div>
				{report.note && (
					<div className="mt-5 max-w-[65ch] rounded-md bg-muted px-4 py-3 text-sm break-inside-avoid">
						<p className="font-semibold">{m.a_note_with_this_report()}</p>
						<p className="mt-1 whitespace-pre-line text-pretty break-words">{report.note}</p>
					</div>
				)}
			</header>
			<Headline report={report} />
			{report.rivals && !missing.has("rivals") && <Rivals rows={report.rivals} />}
			{report.assistants && !missing.has("assistants") && <Assistants rows={report.assistants} />}
			{report.questions && !missing.has("questions") && <Questions sides={report.questions} />}
			{report.sources && !missing.has("sources") && <Sources rows={report.sources} brand={report.brand} />}
			{report.actions && !missing.has("actions") && <Actions rows={report.actions} />}
			{report.value && <ValueEstimate value={report.value} />}
			<footer className="border-t pt-4 text-xs text-pretty text-muted-foreground break-inside-avoid">
				<p className="max-w-[75ch]">{m.how_these_figures_are_made()}</p>
				<p className="mt-2">
					{look
						? m.prepared_by_on({ name: look.name, date: formatLongDate(report.made) })
						: m.made_with_on({ appName: madeWith, date: formatLongDate(report.made) })}
					{look && !look.hideCredit && ` ${m.made_with({ appName: madeWith })}`}
				</p>
				{checkUrl && (
					<p className="mt-1">
						<a href={checkUrl} className="font-medium text-foreground underline underline-offset-4">
							{m.see_if_ai_names_your_brand()}
						</a>
						{/* On paper a link is only its words, so the printed copy spells the address out. */}
						<span className="hidden print:inline"> {checkUrl.replace(/^https?:\/\/|\?.*$/g, "")}</span>
					</p>
				)}
			</footer>
		</article>
	);
}
