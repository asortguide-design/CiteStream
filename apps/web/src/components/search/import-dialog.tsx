import type { SearchKind } from "@workspace/lib/search-data/types";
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
import { useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { CsvFileInput } from "@/components/prove/csv-file-input";
import { RowProblems } from "@/components/prove/row-problems";
import type { useSearchWrites } from "@/hooks/use-search-data";
import { MAX_SEARCH_ROWS, readSearchCsv, rowsIn, type SearchCsvProblem, type SearchCsvResult } from "@/lib/search-csv";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

const COPY = {
	keywords: { title: m.import_keywords, detail: m.import_keywords_detail, columns: m.keywords_file_columns_missing },
	backlinks: {
		title: m.import_backlinks,
		detail: m.import_backlinks_detail,
		columns: m.backlinks_file_columns_missing,
	},
};

const PROBLEMS: Record<SearchCsvProblem, (value: string) => string> = {
	bad_position: (value) => m.position_must_be_number({ value }),
	bad_link: (value) => m.link_must_be_address({ value }),
};

function fileProblem(kind: SearchKind, problem: NonNullable<SearchCsvResult["fileProblem"]>): string {
	if (problem === "empty") return m.file_has_no_rows();
	if (problem === "missing_columns") return COPY[kind].columns();
	return m.search_file_too_many_rows({ max: MAX_SEARCH_ROWS.toLocaleString(getLocale()) });
}

function readyText(data: NonNullable<SearchCsvResult["data"]>): string {
	const count = rowsIn(data);
	if (count === 0) return m.no_search_rows();
	if (data.kind === "keywords") return m.keywords_ready({ count });
	return data.total === null ? m.sites_ready({ count }) : m.links_ready({ count, sites: data.domains });
}

export function SearchImportDialog({
	kind,
	site,
	open,
	onOpenChange,
	importFile,
}: {
	kind: SearchKind;
	site: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	importFile: ReturnType<typeof useSearchWrites>["importFile"];
}) {
	const [read, setRead] = useState<SearchCsvResult | "too_big" | null>(null);
	const errorMessage = useWriteErrorMessage();
	const result = read === "too_big" ? null : read;
	const problem =
		read === "too_big" ? m.file_too_big() : result?.fileProblem ? fileProblem(kind, result.fileProblem) : null;
	const data = result?.data ?? null;

	const close = (next: boolean) => {
		if (importFile.isPending) return;
		if (!next) {
			setRead(null);
			importFile.reset();
		}
		onOpenChange(next);
	};

	return (
		<Dialog open={open} onOpenChange={close}>
			<DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{COPY[kind].title()}</DialogTitle>
					<DialogDescription>
						{COPY[kind].detail()} {m.import_is_for_site({ site })}
					</DialogDescription>
				</DialogHeader>
				<CsvFileInput onTooBig={() => setRead("too_big")} onText={(text) => setRead(readSearchCsv(kind, text))} />
				<FormError message={problem} />
				{data && (
					<div className="min-w-0 space-y-3">
						<p className="text-sm font-medium">{readyText(data)}</p>
						<RowProblems
							problems={(result?.errors ?? []).map((error) => ({
								line: error.line,
								text: PROBLEMS[error.problem](error.value),
							}))}
						/>
					</div>
				)}
				<FormError message={importFile.error && errorMessage(importFile.error, m.that_didnt_work())} />
				<DialogFooter>
					<Button variant="outline" onClick={() => close(false)} disabled={importFile.isPending}>
						{m.cancel()}
					</Button>
					<Button
						disabled={!data || rowsIn(data) === 0 || importFile.isPending}
						onClick={() =>
							data &&
							importFile.mutate(data, {
								onSuccess: () => {
									setRead(null);
									onOpenChange(false);
								},
							})
						}
					>
						{importFile.isPending && <Spinner />}
						{m.import_action()}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
