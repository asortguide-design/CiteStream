import { IconFileText } from "@tabler/icons-react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { useEffect, useState } from "react";
import { CopyField } from "@/components/copy-button";
import { EmptyState, LoadFailed, Pill, Section } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/prove/confirm-dialog";
import { ReportBuilder } from "@/components/prove/report-builder";
import { reportPeriod } from "@/components/prove/report-view";
import { useAppOrigin } from "@/hooks/use-app-origin";
import { useBrand } from "@/hooks/use-brands";
import { type SharedReportRow, useRevokeReport, useSharedReports } from "@/hooks/use-shared-reports";
import { dateFormatter } from "@/lib/date-formatter";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/reports")({
	staticData: { crumb: m.reports },
	validateSearch: (search: Record<string, unknown>): { new?: true } => (search.new ? { new: true } : {}),
	head: pageHead({ description: m.reports_description }),
	component: ReportsPage,
});

const shortDay = (iso: string) =>
	dateFormatter({ month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));

function CopyLinkButton({ url }: { url: string }) {
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 2000);
		return () => clearTimeout(timer);
	}, [copied]);
	return (
		<Button
			variant="outline"
			size="sm"
			onClick={() =>
				navigator.clipboard.writeText(url).then(
					() => setCopied(true),
					() => {},
				)
			}
		>
			<span aria-live="polite">{copied ? m.copied() : m.copy_link()}</span>
		</Button>
	);
}

function StatePill({ report }: { report: SharedReportRow }) {
	if (report.state === "revoked") return <Pill tone="negative">{m.revoked()}</Pill>;
	if (report.state === "expired") return <Pill tone="caution">{m.expired()}</Pill>;
	return <Pill tone="positive">{m.link_works()}</Pill>;
}

function ReportList({
	reports,
	onRevoke,
}: {
	reports: SharedReportRow[];
	onRevoke: (report: SharedReportRow) => void;
}) {
	const origin = useAppOrigin();
	return (
		<Section title={m.shared_reports()} description={m.shared_reports_note()} flush>
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead className="pl-4">{m.report()}</TableHead>
						<TableHead>{m.created()}</TableHead>
						<TableHead>{m.link()}</TableHead>
						<TableHead className="text-right">{m.views()}</TableHead>
						<TableHead className="pr-4 text-right">
							<span className="sr-only">{m.actions_column()}</span>
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{reports.map((report) => {
						const url = `${origin}/r/${report.token}`;
						return (
							<TableRow key={report.id}>
								<TableCell className="min-w-44 max-w-80 pl-4 whitespace-normal">
									<span className="font-medium break-words">{report.title}</span>
									{report.from && report.to && (
										<span className="block text-xs text-muted-foreground">{reportPeriod(report.from, report.to)}</span>
									)}
								</TableCell>
								<TableCell>
									{shortDay(report.createdAt)}
									{report.createdBy && <span className="block text-xs text-muted-foreground">{report.createdBy}</span>}
								</TableCell>
								<TableCell>
									<StatePill report={report} />
									{report.state === "live" && report.expiresAt && (
										<span className="mt-0.5 block text-xs text-muted-foreground">
											{m.until_date({ date: shortDay(report.expiresAt) })}
										</span>
									)}
								</TableCell>
								<TableCell className="text-right tabular-nums">{report.views}</TableCell>
								<TableCell className="pr-4">
									{report.state === "live" && (
										<div className="flex justify-end gap-2">
											<a
												href={`/r/${report.token}`}
												target="_blank"
												rel="noreferrer"
												className={buttonVariants({ variant: "outline", size: "sm" })}
											>
												{m.open()}
											</a>
											<CopyLinkButton url={url} />
											<Button
												variant="ghost"
												size="sm"
												aria-label={m.revoke_title({ title: report.title })}
												onClick={() => onRevoke(report)}
											>
												{m.revoke()}
											</Button>
										</div>
									)}
								</TableCell>
							</TableRow>
						);
					})}
				</TableBody>
			</Table>
		</Section>
	);
}

function SharedDialog({ token, onClose }: { token: string | null; onClose: () => void }) {
	const origin = useAppOrigin();
	return (
		<Dialog open={token !== null} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{m.your_report_is_ready()}</DialogTitle>
					<DialogDescription>{m.anyone_with_link_can_read()}</DialogDescription>
				</DialogHeader>
				<CopyField value={`${origin}/r/${token}`} label={m.report_link()} />
				<DialogFooter>
					<Button variant="outline" onClick={onClose}>
						{m.done()}
					</Button>
					<a href={`/r/${token}`} target="_blank" rel="noreferrer" className={buttonVariants()}>
						{m.open_report()}
					</a>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function ReportsPage() {
	const navigate = useNavigate({ from: Route.fullPath });
	const building = Route.useSearch().new === true;
	const { data: brand } = useBrand();
	const reports = useSharedReports();
	const revoke = useRevokeReport();
	const [sharedToken, setSharedToken] = useState<string | null>(null);
	const [revoking, setRevoking] = useState<SharedReportRow | null>(null);
	const show = (view: { new?: true }) => navigate({ search: view });
	const newReport = <Button onClick={() => show({ new: true })}>{m.new_report()}</Button>;

	if (building) {
		return (
			<PageHeader title={m.new_report()} subtitle={m.new_report_description()}>
				{brand ? (
					<ReportBuilder
						brandName={brand.name}
						onCancel={() => show({})}
						onShared={(token) => {
							setSharedToken(token);
							show({});
						}}
					/>
				) : (
					<Skeleton className="h-96 w-full" />
				)}
			</PageHeader>
		);
	}

	return (
		<PageHeader
			title={m.reports()}
			subtitle={m.reports_description()}
			actions={reports.data?.length ? newReport : undefined}
		>
			{reports.isError && !reports.data ? (
				<LoadFailed onRetry={() => reports.refetch()} />
			) : !reports.data ? (
				<Skeleton className="h-64 w-full" />
			) : reports.data.length === 0 ? (
				<EmptyState icon={IconFileText} title={m.no_reports_yet()} action={newReport}>
					{m.no_reports_yet_detail()}
				</EmptyState>
			) : (
				<ReportList reports={reports.data} onRevoke={setRevoking} />
			)}
			<SharedDialog token={sharedToken} onClose={() => setSharedToken(null)} />
			<ConfirmDialog
				open={revoking !== null}
				onOpenChange={(open) => !open && setRevoking(null)}
				title={m.revoke_this_link()}
				description={m.revoke_this_link_detail({ title: revoking?.title ?? "" })}
				confirmLabel={m.revoke_link()}
				onConfirm={async () => {
					if (revoking) await revoke.mutateAsync(revoking.id);
				}}
			/>
		</PageHeader>
	);
}
