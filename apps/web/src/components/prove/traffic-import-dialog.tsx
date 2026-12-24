import { Button } from "@workspace/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Spinner } from "@workspace/ui/components/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { useState } from "react";
import { CsvFileInput } from "@/components/prove/csv-file-input";
import { RowProblems } from "@/components/prove/row-problems";
import { WriteErrorMessage } from "@/components/write-error-message";
import { useTrafficWrites } from "@/hooks/use-traffic";
import { assistantLabel } from "@/lib/ai-referrers";
import { formatLongDate } from "@/lib/chart-utils";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatMoney } from "@/lib/money";
import { calendarDayInTimezone } from "@/lib/timezone-utils";
import {
	MAX_TRAFFIC_ROWS,
	readTrafficCsv,
	TRAFFIC_CSV_COLUMNS,
	type TrafficCsvProblem,
	type TrafficCsvResult,
} from "@/lib/traffic-csv";
import { browserTimezone } from "@/lib/viewer-timezone";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

const PREVIEWED = 5;

const PROBLEMS: Record<TrafficCsvProblem, (value: string) => string> = {
	bad_date: (value) => m.date_must_be_iso({ value }),
	future_date: (value) => m.date_is_in_future({ value }),
	bad_sessions: (value) => m.sessions_must_be_whole({ value }),
	bad_conversions: (value) => m.conversions_must_be_number({ value }),
	bad_revenue: (value) => m.revenue_must_be_number({ value }),
};

const FILE_PROBLEMS: Record<NonNullable<TrafficCsvResult["fileProblem"]>, () => string> = {
	empty: m.file_has_no_rows,
	missing_columns: m.traffic_file_columns_missing,
	too_many_rows: () => m.file_has_too_many_rows({ max: MAX_TRAFFIC_ROWS.toLocaleString(getLocale()) }),
};

function downloadExample() {
	const today = calendarDayInTimezone(browserTimezone());
	downloadCsv("ai-visits-example.csv", toCsv([...TRAFFIC_CSV_COLUMNS], [[today, "chatgpt.com", "/", 12, 1, 0]]));
}

function Preview({ read, currency }: { read: TrafficCsvResult; currency: string }) {
	const visits = read.rows.reduce((sum, row) => sum + row.sessions, 0);
	const days = read.rows.map((row) => row.day).sort();
	return (
		<div className="min-w-0 space-y-3">
			<p className="text-sm font-medium">
				{read.rows.length > 0
					? m.visits_ready_between({
							count: visits,
							from: formatLongDate(days[0]),
							to: formatLongDate(days[days.length - 1]),
						})
					: m.no_ai_visits_in_file()}
			</p>
			{read.otherSources > 0 && (
				<p className="text-sm text-muted-foreground">{m.count_other_sources({ count: read.otherSources })}</p>
			)}
			{read.rows.length > 0 && (
				<div className="rounded-md border">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>{m.day()}</TableHead>
								<TableHead>{m.assistant()}</TableHead>
								<TableHead>{m.landing_page()}</TableHead>
								<TableHead className="text-right">{m.visits()}</TableHead>
								<TableHead className="text-right">{m.revenue()}</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{read.rows.slice(0, PREVIEWED).map((row) => (
								<TableRow key={`${row.day} ${row.assistant} ${row.landingPage}`}>
									<TableCell>{row.day}</TableCell>
									<TableCell>{assistantLabel(row.assistant)}</TableCell>
									<TableCell className="max-w-40 truncate">{row.landingPage || m.not_known()}</TableCell>
									<TableCell className="text-right tabular-nums">{row.sessions.toLocaleString(getLocale())}</TableCell>
									<TableCell className="text-right tabular-nums">{formatMoney(row.revenue, currency)}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}
			<RowProblems
				problems={read.errors.map((error) => ({ line: error.line, text: PROBLEMS[error.problem](error.value) }))}
			/>
		</div>
	);
}

export function TrafficImportDialog({
	open,
	onOpenChange,
	currency,
	connected,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	currency: string;
	connected: boolean;
}) {
	const [read, setRead] = useState<TrafficCsvResult | null>(null);
	const [tooBig, setTooBig] = useState(false);
	const { importRows } = useTrafficWrites();
	const writeError = useWriteErrorMessage();
	const fileProblem = tooBig ? m.file_too_big() : read?.fileProblem ? FILE_PROBLEMS[read.fileProblem]() : null;

	const close = (next: boolean) => {
		if (importRows.isPending) return;
		if (!next) {
			setRead(null);
			setTooBig(false);
			importRows.reset();
		}
		onOpenChange(next);
	};

	return (
		<Dialog open={open} onOpenChange={close}>
			<DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{m.import_visits()}</DialogTitle>
					<DialogDescription>
						{m.import_visits_detail()} {connected && m.import_visits_overlap()}
					</DialogDescription>
				</DialogHeader>
				<Button variant="link" className="h-auto w-fit p-0" onClick={downloadExample}>
					{m.download_example_file()}
				</Button>
				<CsvFileInput
					onTooBig={() => {
						setRead(null);
						setTooBig(true);
					}}
					onText={(text) => {
						setTooBig(false);
						setRead(readTrafficCsv(text, calendarDayInTimezone(browserTimezone())));
					}}
				/>
				{fileProblem && (
					<p role="alert" className="text-sm text-negative">
						{fileProblem}
					</p>
				)}
				{read && !read.fileProblem && <Preview read={read} currency={currency} />}
				{importRows.isError && (
					<p role="alert" className="text-sm text-negative">
						<WriteErrorMessage message={writeError(importRows.error, m.that_didnt_work())} />
					</p>
				)}
				<DialogFooter>
					<Button variant="outline" onClick={() => close(false)} disabled={importRows.isPending}>
						{m.cancel()}
					</Button>
					<Button
						disabled={!read?.rows.length || importRows.isPending}
						onClick={() =>
							importRows.mutate(read?.rows ?? [], {
								onSuccess: () => {
									setRead(null);
									onOpenChange(false);
								},
							})
						}
					>
						{importRows.isPending && <Spinner />}
						{m.import_action()}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
