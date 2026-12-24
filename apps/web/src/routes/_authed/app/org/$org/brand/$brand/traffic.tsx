import { IconRoute } from "@tabler/icons-react";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Label } from "@workspace/ui/components/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { EmptyState, FigureRow, LoadFailed, Section } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/prove/confirm-dialog";
import { VisitsChart, WeekByWeek } from "@/components/prove/traffic-charts";
import { TrafficConnectDialog } from "@/components/prove/traffic-connect-dialog";
import { TrafficImportDialog } from "@/components/prove/traffic-import-dialog";
import { WriteErrorMessage } from "@/components/write-error-message";
import { useAutoRefresh, useTraffic, useTrafficWrites } from "@/hooks/use-traffic";
import { generateDateRange } from "@/lib/chart-utils";
import { dateFormatter } from "@/lib/date-formatter";
import { formatMoney } from "@/lib/money";
import { pageHead } from "@/lib/route-head";
import { TRAFFIC_WINDOWS, type TrafficWindow, trafficSeries, weeklyPoints } from "@/lib/traffic";
import { trafficProblemMessage } from "@/lib/traffic-problem";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { TrafficOverview } from "@/server/traffic-core";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/traffic")({
	staticData: { crumb: m.ai_traffic },
	head: pageHead({ description: m.ai_traffic_description }),
	component: TrafficPage,
});

type Connection = NonNullable<TrafficOverview["connection"]>;

const whole = (value: number) => Math.round(value).toLocaleString(getLocale());
const moment = (iso: string) =>
	dateFormatter({ month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

function changeNote(now: number, before: number | undefined, days: number): string {
	if (before === undefined) return m.no_earlier_visits();
	const change = now - before;
	if (change === 0) return m.same_as_before_days({ days });
	const count = whole(Math.abs(change));
	return change > 0 ? m.more_than_before_days({ count, days }) : m.fewer_than_before_days({ count, days });
}

function DisconnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const [deleteVisits, setDeleteVisits] = useState(false);
	const { disconnect } = useTrafficWrites();
	return (
		<ConfirmDialog
			open={open}
			onOpenChange={onOpenChange}
			title={m.disconnect_google_analytics()}
			description={m.disconnect_google_analytics_detail()}
			confirmLabel={m.disconnect()}
			onConfirm={() => disconnect.mutateAsync(deleteVisits)}
		>
			<Label className="font-normal">
				<Checkbox checked={deleteVisits} onCheckedChange={setDeleteVisits} />
				{m.also_delete_synced_visits()}
			</Label>
		</ConfirmDialog>
	);
}

function ConnectionBar({
	connection,
	sync,
	onReconnect,
	onDisconnect,
}: {
	connection: Connection;
	sync: ReturnType<typeof useTrafficWrites>["sync"];
	onReconnect: () => void;
	onDisconnect: () => void;
}) {
	const writeError = useWriteErrorMessage();
	return (
		<div className="rounded-lg border px-4 py-3 text-sm">
			<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
				<p className="min-w-0 break-words">
					<span className="font-medium">{m.google_analytics_property({ id: connection.propertyId })}</span>{" "}
					<span className="text-muted-foreground">
						{connection.lastSyncedAt
							? m.updated_at_time({ time: moment(connection.lastSyncedAt) })
							: m.not_updated_yet()}
					</span>
				</p>
				<div className="flex gap-2">
					<Button variant="outline" size="sm" onClick={() => sync.mutate()} disabled={sync.isPending}>
						{sync.isPending && <Spinner />}
						{sync.isPending ? m.updating() : m.update_now()}
					</Button>
					<Button variant="ghost" size="sm" onClick={onDisconnect}>
						{m.disconnect()}
					</Button>
				</div>
			</div>
			{sync.isError && (
				<p role="alert" className="mt-2 text-negative">
					<WriteErrorMessage message={writeError(sync.error, m.that_didnt_work())} />
				</p>
			)}
			{connection.lastError && !sync.isPending && (
				<div role="alert" className="mt-2 rounded-md bg-negative-soft px-3 py-2 text-negative">
					<p className="break-words">{trafficProblemMessage(connection.lastError, connection.accountEmail)}</p>
					<p className="mt-1">
						{m.showing_visits_until_last_update()}{" "}
						<button type="button" onClick={onReconnect} className="font-medium underline underline-offset-2">
							{m.connect_again()}
						</button>
					</p>
				</div>
			)}
		</div>
	);
}

function LandingPages({ data }: { data: TrafficOverview }) {
	return (
		<Section title={m.where_visitors_land()} description={m.where_visitors_land_note()} flush>
			{data.pages.length === 0 ? (
				<p className="px-4 pb-4 text-sm text-muted-foreground">{m.no_landing_pages()}</p>
			) : (
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead className="pl-4">{m.landing_page()}</TableHead>
							<TableHead className="text-right">{m.visits()}</TableHead>
							<TableHead className="text-right">{m.conversions()}</TableHead>
							<TableHead className="text-right">{m.revenue()}</TableHead>
							<TableHead className="pr-4 pl-10">{m.cited_in_answers()}</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{data.pages.map((page) => (
							<TableRow key={page.page}>
								<TableCell className="max-w-80 min-w-40 pl-4 font-medium break-all whitespace-normal">
									{page.page}
								</TableCell>
								<TableCell className="text-right tabular-nums">{whole(page.sessions)}</TableCell>
								<TableCell className="text-right tabular-nums">{whole(page.conversions)}</TableCell>
								<TableCell className="text-right tabular-nums">
									{formatMoney(page.revenue, data.currency, { whole: true })}
								</TableCell>
								<TableCell className="pr-4 pl-10">
									{page.citations > 0 ? (
										m.cited_count_times({ count: page.citations })
									) : (
										<span className="text-muted-foreground">{m.not_cited()}</span>
									)}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
		</Section>
	);
}

function Visits({ data, days }: { data: TrafficOverview; days: TrafficWindow }) {
	const dates = generateDateRange(new Date(data.from), new Date(data.to));
	const series = trafficSeries(data.days, dates);
	const byDay = new Map(dates.map((date, index) => [date, series.reduce((sum, s) => sum + s.values[index], 0)]));
	const weeks = weeklyPoints(dates, byDay, new Map(data.visibility.map((row) => [row.date, row])));
	const { totals, previous } = data;
	return (
		<>
			<FigureRow
				figures={[
					{
						label: m.visits_from_ai(),
						value: whole(totals.sessions),
						note: changeNote(totals.sessions, previous?.sessions, days),
					},
					{
						label: m.conversions(),
						value: whole(totals.conversions),
						note:
							totals.sessions > 0
								? m.rate_of_visits({ rate: `${((totals.conversions / totals.sessions) * 100).toFixed(1)}%` })
								: undefined,
					},
					{
						label: m.revenue(),
						value: formatMoney(totals.revenue, data.currency, { whole: true }),
						note: m.as_recorded_by_source(),
					},
				]}
			/>
			{series.length === 0 ? (
				<EmptyState title={m.no_visits_in_period()}>{m.no_visits_in_period_detail()}</EmptyState>
			) : (
				<>
					<Section title={m.visits_over_time()} description={m.visits_over_time_note()}>
						<VisitsChart dates={dates} series={series} />
					</Section>
					<Section title={m.visits_next_to_mentions()} description={m.visits_next_to_mentions_note()}>
						<WeekByWeek weeks={weeks} />
					</Section>
					<LandingPages data={data} />
				</>
			)}
		</>
	);
}

function Notes({ data }: { data: TrafficOverview }) {
	return (
		<div className="max-w-[75ch] space-y-1 text-sm text-pretty text-muted-foreground">
			{data.skippedImportDays > 0 && <p>{m.imported_days_skipped({ count: data.skippedImportDays })}</p>}
			<p>{m.one_source_per_day()}</p>
			<p>{m.visits_undercount()}</p>
		</div>
	);
}

function TrafficPage() {
	const [days, setDays] = useState<TrafficWindow>(30);
	const [dialog, setDialog] = useState<"connect" | "import" | "disconnect" | null>(null);
	const traffic = useTraffic(days);
	const { sync } = useTrafficWrites();
	const { data } = traffic;
	useAutoRefresh(data?.connection, sync);
	const windows = Object.fromEntries(TRAFFIC_WINDOWS.map((value) => [value, m.last_count_days({ days: value })]));
	const toggle = (name: NonNullable<typeof dialog>) => (open: boolean) => setDialog(open ? name : null);
	const setUp = data && (data.hasVisits || data.connection);

	return (
		<PageHeader
			title={m.ai_traffic()}
			subtitle={m.ai_traffic_description()}
			actions={
				setUp && (
					<div className="flex max-w-[calc(100vw-2rem)] flex-wrap gap-2">
						<Select
							items={windows}
							value={String(days)}
							onValueChange={(value) => setDays(Number(value) as TrafficWindow)}
						>
							<SelectTrigger aria-label={m.period()}>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{TRAFFIC_WINDOWS.map((value) => (
									<SelectItem key={value} value={String(value)}>
										{windows[value]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<Button variant="outline" onClick={() => setDialog("import")}>
							{m.import_csv()}
						</Button>
						{!data.connection && (
							<Button onClick={() => setDialog("connect")} disabled={!data.canConnect}>
								{m.connect_google_analytics()}
							</Button>
						)}
					</div>
				)
			}
		>
			{traffic.isError && !data ? (
				<LoadFailed onRetry={() => traffic.refetch()} />
			) : !data ? (
				<div className="space-y-6">
					<Skeleton className="h-24 w-full" />
					<Skeleton className="h-80 w-full" />
				</div>
			) : setUp ? (
				<div className={cn("space-y-6", traffic.isPlaceholderData && "opacity-60")}>
					{data.connection && (
						<ConnectionBar
							connection={data.connection}
							sync={sync}
							onReconnect={() => setDialog("connect")}
							onDisconnect={() => setDialog("disconnect")}
						/>
					)}
					<Visits data={data} days={days} />
					<Notes data={data} />
				</div>
			) : (
				<EmptyState
					icon={IconRoute}
					title={m.see_who_ai_sends()}
					action={
						<div className="flex flex-wrap gap-2">
							<Button onClick={() => setDialog("connect")} disabled={!data.canConnect}>
								{m.connect_google_analytics()}
							</Button>
							<Button variant="outline" onClick={() => setDialog("import")}>
								{m.import_csv()}
							</Button>
						</div>
					}
				>
					<p>{m.see_who_ai_sends_detail()}</p>
					{!data.canConnect && <p className="mt-2 text-caution">{m.encryption_key_needed()}</p>}
					<p className="mt-2">{m.shopify_not_connected()}</p>
				</EmptyState>
			)}
			<TrafficConnectDialog open={dialog === "connect"} onOpenChange={toggle("connect")} />
			<TrafficImportDialog
				open={dialog === "import"}
				onOpenChange={toggle("import")}
				currency={data?.currency ?? "USD"}
				connected={Boolean(data?.connection)}
			/>
			<DisconnectDialog open={dialog === "disconnect"} onOpenChange={toggle("disconnect")} />
		</PageHeader>
	);
}
