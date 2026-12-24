import { IconDots, IconNotebook } from "@tabler/icons-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Input } from "@workspace/ui/components/input";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { type ChangeEvent, type ReactNode, useRef, useState } from "react";
import { ConfirmDialog, FormError } from "@/components/act/confirm-dialog";
import { EmptyState, LoadFailed, Section } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { RichMessage } from "@/components/rich-message";
import { type Fact, FactDialog, ImportFactsDialog } from "@/components/trust/fact-dialogs";
import { FactsTable } from "@/components/trust/facts-table";
import { useChangeFacts, useFacts } from "@/hooks/use-facts";
import { useBrandParams } from "@/hooks/use-route-params";
import { downloadCsv } from "@/lib/csv";
import { type FactImport, factsToCsv, MAX_FACTS, parseFactsCsv } from "@/lib/facts";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/settings/knowledge")({
	staticData: { crumb: m.knowledge_base },
	head: pageHead({ description: m.knowledge_subtitle }),
	component: KnowledgePage,
});

const MAX_CSV_BYTES = 500_000;

type Open =
	| { dialog: "add" | "paste" }
	| { dialog: "edit" | "delete"; fact: Fact }
	| { dialog: "file"; parsed: FactImport }
	| null;

function DeleteFact({ fact, onClose, onDeleted }: { fact: Fact; onClose: () => void; onDeleted: () => void }) {
	const { mutate: change, isPending, error } = useChangeFacts();
	const errorMessage = useWriteErrorMessage();
	return (
		<ConfirmDialog
			open
			title={m.delete_fact_title()}
			confirmLabel={m.delete_fact()}
			pending={isPending}
			error={error && errorMessage(error, m.couldnt_delete())}
			onClose={onClose}
			onConfirm={() =>
				change(
					{ type: "delete", factId: fact.id },
					{
						onSuccess: () => {
							onDeleted();
							onClose();
						},
					},
				)
			}
		>
			{m.delete_fact_detail({ topic: fact.topic, statement: fact.statement })}
		</ConfirmDialog>
	);
}

function WhereFactsGo() {
	const params = useBrandParams();
	return (
		<p className="text-sm text-pretty text-muted-foreground">
			<RichMessage
				message={m.where_facts_go}
				tags={{
					check: (children) => (
						<Link
							to="/app/org/$org/brand/$brand/fact-check"
							params={params}
							className="font-medium text-foreground underline underline-offset-2"
						>
							{children}
						</Link>
					),
					studio: (children) => (
						<Link
							to="/app/org/$org/brand/$brand/content"
							params={params}
							className="font-medium text-foreground underline underline-offset-2"
						>
							{children}
						</Link>
					),
				}}
			/>
		</p>
	);
}

function MoreMenu({ facts, onPaste, onFile }: { facts: Fact[]; onPaste: () => void; onFile: () => void }) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label={m.more_ways_to_add()} />}>
				<IconDots className="size-4" />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-44">
				<DropdownMenuItem onClick={onPaste}>{m.paste_facts()}</DropdownMenuItem>
				<DropdownMenuItem onClick={onFile}>{m.import_csv()}</DropdownMenuItem>
				<DropdownMenuItem disabled={facts.length === 0} onClick={() => downloadCsv("facts.csv", factsToCsv(facts))}>
					{m.export_csv()}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function FactsList({ facts, onOpen }: { facts: Fact[]; onOpen: (open: Open) => void }) {
	const [search, setSearch] = useState("");
	const term = search.trim().toLowerCase();
	const shown = facts.filter((fact) => `${fact.topic} ${fact.statement}`.toLowerCase().includes(term));
	return (
		<Section flush>
			<div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
				<Input
					type="search"
					value={search}
					onChange={(event) => setSearch(event.target.value)}
					placeholder={m.search_facts()}
					aria-label={m.search_facts()}
					className="max-w-72"
				/>
				<p role="status" className="text-sm text-muted-foreground">
					{term
						? m.count_of_total_facts({ count: shown.length, total: facts.length })
						: m.count_of_max_facts({ count: facts.length, max: MAX_FACTS })}
				</p>
			</div>
			{shown.length === 0 ? (
				<p className="px-4 py-6 text-sm text-muted-foreground">{m.no_facts_match()}</p>
			) : (
				<FactsTable
					facts={shown}
					onEdit={(fact) => onOpen({ dialog: "edit", fact })}
					onDelete={(fact) => onOpen({ dialog: "delete", fact })}
				/>
			)}
		</Section>
	);
}

function KnowledgePage() {
	const { data: facts, isLoading, isError, refetch } = useFacts();
	const [open, setOpen] = useState<Open>(null);
	const [saved, setSaved] = useState("");
	const [fileError, setFileError] = useState<string | null>(null);
	const file = useRef<HTMLInputElement>(null);
	const close = () => setOpen(null);
	const show = (next: Open) => {
		setSaved("");
		setFileError(null);
		setOpen(next);
	};

	const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
		const [chosen] = event.target.files ?? [];
		event.target.value = "";
		if (!chosen) return;
		if (chosen.size > MAX_CSV_BYTES) {
			show(null);
			setFileError(m.csv_too_large());
			return;
		}
		show({ dialog: "file", parsed: parseFactsCsv(await chosen.text(), facts ?? []) });
	};

	const addButtons = facts && (
		<>
			<Button onClick={() => show({ dialog: "add" })}>{m.add_fact()}</Button>
			<MoreMenu facts={facts} onPaste={() => show({ dialog: "paste" })} onFile={() => file.current?.click()} />
		</>
	);

	let body: ReactNode = <Skeleton className="h-96" aria-busy="true" />;
	if (isError) body = <LoadFailed onRetry={() => refetch()} />;
	else if (facts?.length === 0) {
		body = (
			<EmptyState
				icon={IconNotebook}
				title={m.no_facts_yet()}
				action={
					<div className="flex flex-wrap gap-2">
						<Button onClick={() => show({ dialog: "add" })}>{m.add_fact()}</Button>
						<Button variant="outline" onClick={() => show({ dialog: "paste" })}>
							{m.paste_facts()}
						</Button>
					</div>
				}
			>
				{m.no_facts_yet_detail()}
			</EmptyState>
		);
	} else if (facts && !isLoading) body = <FactsList facts={facts} onOpen={show} />;

	return (
		<PageHeader title={m.knowledge_base()} subtitle={m.knowledge_subtitle()} actions={addButtons}>
			<div className="space-y-4">
				<WhereFactsGo />
				<p role="status" className="text-sm text-positive empty:hidden">
					{saved}
				</p>
				<FormError message={fileError} />
				{body}
			</div>
			<input
				ref={file}
				type="file"
				accept=".csv,text/csv"
				className="hidden"
				aria-label={m.import_csv()}
				onChange={readFile}
			/>
			{(open?.dialog === "add" || open?.dialog === "edit") && (
				<FactDialog
					fact={open.dialog === "edit" ? open.fact : undefined}
					topics={[...new Set((facts ?? []).map((fact) => fact.topic))]}
					onClose={close}
					onSaved={setSaved}
				/>
			)}
			{(open?.dialog === "paste" || open?.dialog === "file") && (
				<ImportFactsDialog
					existing={facts ?? []}
					file={open.dialog === "file" ? open.parsed : undefined}
					onClose={close}
					onSaved={setSaved}
				/>
			)}
			{open?.dialog === "delete" && (
				<DeleteFact fact={open.fact} onClose={close} onDeleted={() => setSaved(m.fact_deleted())} />
			)}
		</PageHeader>
	);
}
