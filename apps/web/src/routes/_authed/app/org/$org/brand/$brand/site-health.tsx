import { IconStethoscope } from "@tabler/icons-react";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import { FormError } from "@/components/act/confirm-dialog";
import { EmptyState, FigureRow, LoadFailed, Section } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { FINDING_COPY } from "@/components/trust/audit-copy";
import { AuditFindings } from "@/components/trust/audit-findings";
import { AuditHistory, CrawlerSection, PagesTable, ScoreBreakdown } from "@/components/trust/audit-tables";
import { formatDay, formatTime } from "@/components/trust/format";
import { useBrand } from "@/hooks/use-brands";
import { useCheckSite, useSiteAudits } from "@/hooks/use-site-health";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { SiteAuditEntry } from "@/server/site-health";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/site-health")({
	staticData: { crumb: m.site_health },
	head: pageHead({ description: m.site_health_subtitle }),
	component: SiteHealthPage,
});

function scoreNote(audit: SiteAuditEntry, before: SiteAuditEntry | undefined): string {
	if (!before) return m.out_of_100();
	const difference = audit.score - before.score;
	const date = formatDay(before.checkedAt);
	if (difference === 0) return m.score_same_as({ date });
	const points = Math.abs(difference);
	return difference > 0 ? m.score_up_since({ points, date }) : m.score_down_since({ points, date });
}

function SinceLastCheck({ audit }: { audit: SiteAuditEntry }) {
	const { changes } = audit;
	if (!changes) return null;
	const groups = [
		{
			title: m.problems_fixed(),
			className: "text-positive",
			items: changes.fixed.map(({ key }) => ({ key, text: FINDING_COPY[key].title() })),
		},
		{
			title: m.getting_better(),
			className: "text-positive",
			items: changes.improved.map(({ key, before, now }) => ({
				key,
				text: m.finding_pages_down({ title: FINDING_COPY[key].title(), before, now }),
			})),
		},
		{
			title: m.new_problems(),
			className: "text-negative",
			items: changes.appeared.map((key) => ({ key, text: FINDING_COPY[key].title() })),
		},
	].filter((group) => group.items.length > 0);

	return (
		<Section title={m.since_the_last_check()}>
			{groups.length === 0 ? (
				<p className="text-sm text-muted-foreground">{m.nothing_changed_since()}</p>
			) : (
				<dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-flow-col sm:auto-cols-fr">
					{groups.map((group) => (
						<div key={group.title}>
							<dt className={`font-medium ${group.className}`}>{group.title}</dt>
							{group.items.map((item) => (
								<dd key={item.key} className="mt-1 text-pretty">
									{item.text}
								</dd>
							))}
						</div>
					))}
				</dl>
			)}
		</Section>
	);
}

function Audit({ audits }: { audits: SiteAuditEntry[] }) {
	const [audit, before] = audits;
	const { data: brand } = useBrand();
	const { result } = audit;
	const opened = result.pages.filter((page) => page.state === "ok").length;
	return (
		<div className="space-y-5">
			<FigureRow
				figures={[
					{ label: m.score(), value: audit.score, note: scoreNote(audit, before), marked: true },
					{
						label: m.pages_that_open(),
						value: m.part_of_whole({ part: opened, whole: result.pages.length }),
						note: m.homepage_and_key_pages(),
					},
					{
						label: m.to_fix(),
						value: result.findings.filter((finding) => finding.points > 0).length,
						note: m.ordered_by_impact(),
					},
					{ label: m.last_checked(), value: formatDay(audit.checkedAt), note: formatTime(audit.checkedAt) },
				]}
			/>
			<SinceLastCheck audit={audit} />
			<div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
				<div className="min-w-0 space-y-5">
					<AuditFindings result={result} site={{ origin: result.origin, name: brand?.name ?? "" }} />
				</div>
				<div className="min-w-0 space-y-5">
					<ScoreBreakdown result={result} />
					<AuditHistory audits={audits} />
				</div>
			</div>
			<CrawlerSection result={result} />
			<PagesTable result={result} />
		</div>
	);
}

function LoadingAudit() {
	return (
		<div className="space-y-5" aria-busy="true">
			<Skeleton className="h-24" />
			<Skeleton className="h-80" />
		</div>
	);
}

function SiteHealthPage() {
	const { data: audits, isLoading, isError, refetch } = useSiteAudits();
	const { mutate: check, isPending, error } = useCheckSite();
	const errorMessage = useWriteErrorMessage();
	const checkButton = (label: string) => (
		<Button onClick={() => check()} disabled={isPending}>
			{isPending && <Spinner className="size-3.5" />}
			{isPending ? m.reading_your_site() : label}
		</Button>
	);

	return (
		<PageHeader
			title={m.site_health()}
			subtitle={m.site_health_subtitle()}
			actions={audits && audits.length > 0 && checkButton(m.check_again())}
		>
			<div className="space-y-5">
				<p role="status" className="text-sm text-muted-foreground empty:hidden">
					{isPending && m.reading_your_site_detail()}
				</p>
				<FormError message={error && errorMessage(error, m.couldnt_check_site())} />
				{isLoading && <LoadingAudit />}
				{isError && <LoadFailed onRetry={() => refetch()} />}
				{audits?.length === 0 && (
					<EmptyState icon={IconStethoscope} title={m.not_checked_yet()} action={checkButton(m.check_my_site())}>
						{m.not_checked_yet_detail()}
					</EmptyState>
				)}
				{audits && audits.length > 0 && <Audit audits={audits} />}
			</div>
		</PageHeader>
	);
}
