import { IconHistory } from "@tabler/icons-react";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { EmptyState, LoadFailed } from "@/components/kit";
import { ListPagination } from "@/components/list-pagination";
import { PageHeader } from "@/components/page-header";
import { type ActivityFilters, useActivityExport, useActivityLog } from "@/hooks/use-activity-log";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { ACTIVITY_AREAS, activityText, groupByDay } from "@/lib/activity-text";
import { formatLongDate } from "@/lib/chart-utils";
import { downloadCsv, toCsv } from "@/lib/csv";
import { dateFormatter } from "@/lib/date-formatter";
import { pageHead } from "@/lib/route-head";
import { calendarDayInTimezone, shiftDateStr } from "@/lib/timezone-utils";
import { browserTimezone } from "@/lib/viewer-timezone";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/activity")({
	staticData: { crumb: m.activity },
	head: pageHead({ description: m.activity_description }),
	component: ActivityPage,
});

type ActivityData = NonNullable<ReturnType<typeof useActivityLog>["data"]>;

const ANY = "any";
const localDay = (iso: string) => calendarDayInTimezone(browserTimezone(), new Date(iso));
const clock = (iso: string) => dateFormatter({ hour: "numeric", minute: "2-digit" }).format(new Date(iso));

function dayTitle(day: string): string {
	const today = calendarDayInTimezone(browserTimezone());
	if (day === today) return m.today();
	if (day === shiftDateStr(today, { days: -1 })) return m.yesterday();
	return formatLongDate(day);
}

function PickOne({
	label,
	anyLabel,
	options,
	value,
	onChange,
}: {
	label: string;
	anyLabel: string;
	options: Record<string, string>;
	value: string | undefined;
	onChange: (value: string | undefined) => void;
}) {
	return (
		<Select
			items={{ [ANY]: anyLabel, ...options }}
			value={value ?? ANY}
			onValueChange={(next) => onChange(next === ANY ? undefined : (next as string))}
		>
			<SelectTrigger aria-label={label} className="min-w-40 max-sm:flex-1">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={ANY}>{anyLabel}</SelectItem>
				{Object.entries(options).map(([key, name]) => (
					<SelectItem key={key} value={key}>
						{name}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

function DayList({ data }: { data: ActivityData }) {
	return (
		<div className="rounded-lg border">
			{groupByDay(data.entries, localDay).map((group) => (
				<section key={group.day} className="border-b last:border-b-0">
					<h2 className="border-b bg-muted px-4 py-2 text-sm font-semibold">{dayTitle(group.day)}</h2>
					<ol className="divide-y">
						{group.entries.map((entry) => (
							<li key={entry.id} className="grid grid-cols-[4.5rem_1fr] gap-3 px-4 py-2.5 text-sm">
								<time dateTime={entry.createdAt} className="text-muted-foreground tabular-nums">
									{clock(entry.createdAt)}
								</time>
								<p className="min-w-0 break-words">
									<span className="font-medium">{entry.actorName}</span>{" "}
									<span className="text-muted-foreground">{activityText(entry.kind)}</span> <span>{entry.subject}</span>
								</p>
							</li>
						))}
					</ol>
				</section>
			))}
		</div>
	);
}

function Filters({
	typed,
	person,
	area,
	people,
	onTyped,
	onPerson,
	onArea,
	onClear,
}: {
	typed: string;
	person: string | undefined;
	area: string | undefined;
	people: ActivityData["people"];
	onTyped: (value: string) => void;
	onPerson: (value: string | undefined) => void;
	onArea: (value: string | undefined) => void;
	onClear: (() => void) | undefined;
}) {
	return (
		<search className="mb-4 flex flex-wrap items-center gap-2">
			<Input
				type="search"
				aria-label={m.search_activity()}
				placeholder={m.search_activity()}
				className="w-full sm:w-64"
				value={typed}
				onChange={(e) => onTyped(e.target.value)}
			/>
			<PickOne
				label={m.person()}
				anyLabel={m.everyone()}
				options={Object.fromEntries(people.map((p) => [p.id, p.name]))}
				value={person}
				onChange={onPerson}
			/>
			<PickOne
				label={m.area()}
				anyLabel={m.everywhere()}
				options={Object.fromEntries(Object.entries(ACTIVITY_AREAS).map(([key, name]) => [key, name()]))}
				value={area}
				onChange={onArea}
			/>
			{onClear && (
				<Button variant="ghost" size="sm" onClick={onClear}>
					{m.clear_filters()}
				</Button>
			)}
		</search>
	);
}

function Log({
	activity,
	filtered,
	page,
	onPage,
	onClear,
}: {
	activity: ReturnType<typeof useActivityLog>;
	filtered: boolean;
	page: number;
	onPage: (page: number) => void;
	onClear: () => void;
}) {
	const { data } = activity;
	if (!data) {
		return activity.isError ? <LoadFailed onRetry={() => activity.refetch()} /> : <Skeleton className="h-96 w-full" />;
	}
	if (data.total === 0) {
		return filtered ? (
			<EmptyState
				title={m.nothing_matches_filters()}
				action={
					<Button variant="outline" onClick={onClear}>
						{m.clear_filters()}
					</Button>
				}
			/>
		) : (
			<EmptyState icon={IconHistory} title={m.no_activity_yet()}>
				{m.no_activity_yet_detail()}
			</EmptyState>
		);
	}
	return (
		<div className={cn(activity.isPlaceholderData && "opacity-60")}>
			<DayList data={data} />
			<ListPagination page={page} pageSize={data.pageSize} totalItems={data.total} onPageChange={onPage} />
		</div>
	);
}

function ActivityPage() {
	const params = Route.useParams();
	const [person, setPerson] = useState<string>();
	const [area, setArea] = useState<string>();
	const [typed, setTyped] = useState("");
	const [page, setPage] = useState(0);
	const [exportState, setExportState] = useState<"idle" | "busy" | "failed">("idle");
	const search = useDebouncedValue(typed.trim(), 300);
	const filters: ActivityFilters = { person, area, search: search || undefined };
	const filtered = Boolean(person || area || search);
	const activity = useActivityLog(filters, page);
	const fetchExport = useActivityExport();
	const { data } = activity;

	const refilter = (apply: () => void) => {
		apply();
		setPage(0);
	};
	const clearFilters = () =>
		refilter(() => {
			setPerson(undefined);
			setArea(undefined);
			setTyped("");
		});
	const exportCsv = async () => {
		setExportState("busy");
		try {
			const entries = await fetchExport(filters);
			downloadCsv(
				`activity-${params.brand}.csv`,
				toCsv(
					[m.time(), m.person(), m.what_they_did(), m.details()],
					entries.map((entry) => [entry.createdAt, entry.actorName, activityText(entry.kind), entry.subject]),
				),
			);
			setExportState("idle");
		} catch {
			setExportState("failed");
		}
	};

	const nothingYet = data && data.total === 0 && !filtered;
	return (
		<PageHeader
			title={m.activity()}
			subtitle={m.activity_description()}
			actions={
				data && data.total > 0 ? (
					<Button variant="outline" onClick={exportCsv} disabled={exportState === "busy"}>
						{m.export_csv()}
					</Button>
				) : undefined
			}
		>
			{exportState === "failed" && (
				<p role="alert" className="mb-4 text-sm text-negative">
					{m.that_didnt_work()}
				</p>
			)}
			{!nothingYet && (
				<Filters
					typed={typed}
					person={person}
					area={area}
					people={data?.people ?? []}
					onTyped={(value) => refilter(() => setTyped(value))}
					onPerson={(value) => refilter(() => setPerson(value))}
					onArea={(value) => refilter(() => setArea(value))}
					onClear={filtered ? clearFilters : undefined}
				/>
			)}
			<Log activity={activity} filtered={filtered} page={page} onPage={setPage} onClear={clearFilters} />
		</PageHeader>
	);
}
