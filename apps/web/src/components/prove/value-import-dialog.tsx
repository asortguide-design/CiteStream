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
import { usePromptValueWrites } from "@/hooks/use-prompt-value";
import { formatMoney } from "@/lib/money";
import {
	changedValues,
	readValuesCsv,
	type ValueCsvProblem,
	type ValueCsvResult,
	type ValueRow,
} from "@/lib/prompt-value";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

const PREVIEWED = 5;

const PROBLEMS: Record<ValueCsvProblem, () => string> = {
	unknown_question: m.not_a_tracked_question,
	ambiguous_question: m.several_questions_match,
	bad_searches: m.searches_must_be_whole,
	bad_value: m.value_must_be_amount,
	repeated: m.listed_twice,
};

function Preview({
	read,
	unchanged,
	rows,
	currency,
}: {
	read: ValueCsvResult;
	unchanged: number;
	rows: ValueRow[];
	currency: string;
}) {
	const questions = new Map(rows.map((row) => [row.promptId, row.question]));
	const replaced = read.values.filter((v) => rows.find((row) => row.promptId === v.promptId)?.inputs).length;
	return (
		<div className="min-w-0 space-y-3">
			<p className="text-sm font-medium">
				{m.count_questions_ready({ count: read.values.length })}
				{replaced > 0 && ` ${m.count_replace_current({ count: replaced })}`}
			</p>
			{unchanged > 0 && <p className="text-sm text-muted-foreground">{m.count_already_match({ count: unchanged })}</p>}
			{read.values.length > 0 && (
				<div className="rounded-md border">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>{m.question()}</TableHead>
								<TableHead className="text-right">{m.monthly_searches()}</TableHead>
								<TableHead className="text-right">{m.value_per_visit()}</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{read.values.slice(0, PREVIEWED).map((value) => (
								<TableRow key={value.promptId}>
									<TableCell className="max-w-52 truncate">{questions.get(value.promptId)}</TableCell>
									<TableCell className="text-right tabular-nums">
										{value.monthlySearches.toLocaleString(getLocale())}
									</TableCell>
									<TableCell className="text-right tabular-nums">
										{formatMoney(value.valuePerVisit, currency)}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}
			{read.values.length > PREVIEWED && (
				<p className="text-sm text-muted-foreground">
					{m.and_count_more_rows({ count: read.values.length - PREVIEWED })}
				</p>
			)}
			<RowProblems
				problems={read.errors.map((error) => ({
					line: error.line,
					text: [error.question, PROBLEMS[error.problem]()].filter(Boolean).join(": "),
				}))}
			/>
		</div>
	);
}

export function ValueImportDialog({
	open,
	onOpenChange,
	rows,
	currency,
	onImported,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	rows: ValueRow[];
	currency: string;
	onImported: (count: number) => void;
}) {
	const [read, setRead] = useState<ValueCsvResult | null>(null);
	const [unchanged, setUnchanged] = useState(0);
	const [tooBig, setTooBig] = useState(false);
	const { save } = usePromptValueWrites();
	const writeError = useWriteErrorMessage();

	const close = (next: boolean) => {
		if (save.isPending) return;
		if (!next) {
			setRead(null);
			setTooBig(false);
			save.reset();
		}
		onOpenChange(next);
	};
	const fileProblem = tooBig
		? m.file_too_big()
		: read?.fileProblem === "empty"
			? m.file_has_no_rows()
			: read?.fileProblem === "missing_columns"
				? m.value_file_columns_missing()
				: null;

	return (
		<Dialog open={open} onOpenChange={close}>
			<DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{m.import_values()}</DialogTitle>
					<DialogDescription>{m.import_values_detail()}</DialogDescription>
				</DialogHeader>
				<CsvFileInput
					onTooBig={() => {
						setRead(null);
						setTooBig(true);
					}}
					onText={(text) => {
						setTooBig(false);
						const result = readValuesCsv(
							text,
							rows.map((row) => ({ id: row.promptId, question: row.question })),
						);
						const values = changedValues(result.values, rows);
						setUnchanged(result.values.length - values.length);
						setRead({ ...result, values });
					}}
				/>
				{fileProblem && (
					<p role="alert" className="text-sm text-negative">
						{fileProblem}
					</p>
				)}
				{read && !read.fileProblem && <Preview read={read} unchanged={unchanged} rows={rows} currency={currency} />}
				{save.isError && (
					<p role="alert" className="text-sm text-negative">
						<WriteErrorMessage message={writeError(save.error, m.that_didnt_work())} />
					</p>
				)}
				<DialogFooter>
					<Button variant="outline" onClick={() => close(false)} disabled={save.isPending}>
						{m.cancel()}
					</Button>
					<Button
						disabled={!read?.values.length || save.isPending}
						onClick={() =>
							save.mutate(read?.values ?? [], {
								onSuccess: () => {
									onImported(read?.values.length ?? 0);
									setRead(null);
									onOpenChange(false);
								},
							})
						}
					>
						{save.isPending && <Spinner />}
						{m.import_action()}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
