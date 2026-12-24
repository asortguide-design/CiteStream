import { IconBooks, IconX } from "@tabler/icons-react";
import type { DocumentFailure } from "@workspace/lib/library/limits";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useId, useState } from "react";
import { ConfirmDialog, FormError } from "@/components/act/confirm-dialog";
import { EmptyState, LoadFailed, Pill, Section } from "@/components/kit";
import { AddResearch } from "@/components/library/add-research";
import { PageHeader } from "@/components/page-header";
import { useDocumentPoints, useLibrary, useLibraryWrites } from "@/hooks/use-library";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { LibraryDocument } from "@/server/library-core";

const FAILURES: Record<DocumentFailure, () => string> = {
	unreachable: m.failure_unreachable,
	empty: m.failure_empty,
	model: m.failure_model,
	stopped: m.failure_stopped,
};

function DocumentStatusPill({ document }: { document: LibraryDocument }) {
	if (document.status === "waiting") return <Pill>{m.waiting_to_be_read()}</Pill>;
	if (document.status === "reading") return <Pill tone="caution">{m.being_read()}</Pill>;
	if (document.status === "failed") return <Pill tone="negative">{m.couldnt_be_read()}</Pill>;
	return document.points > 0 ? null : <Pill>{m.nothing_useful_found()}</Pill>;
}

function Lessons({ documentId }: { documentId: string }) {
	const { data: points, error, refetch } = useDocumentPoints(documentId);
	const { removePoint } = useLibraryWrites();
	const errorMessage = useWriteErrorMessage();
	if (error) return <LoadFailed onRetry={() => refetch()} />;
	if (!points) return <Skeleton className="h-24 w-full" />;
	return (
		<>
			<FormError message={removePoint.error && errorMessage(removePoint.error, m.couldnt_remove())} />
			<ul className="divide-y">
				{points.map((point) => (
					<li key={point.id} className="flex items-start gap-3 py-3">
						<div className="min-w-0 flex-1">
							<p className="max-w-[75ch] text-sm text-pretty">{point.point}</p>
							<p className="mt-1 max-w-[75ch] text-xs text-pretty break-words text-muted-foreground">“{point.quote}”</p>
						</div>
						<Button
							variant="ghost"
							size="icon-xs"
							aria-label={m.remove_lesson()}
							disabled={removePoint.isPending}
							onClick={() => removePoint.mutate(point.id)}
						>
							<IconX />
						</Button>
					</li>
				))}
			</ul>
		</>
	);
}

function DocumentRow({ document, onRemove }: { document: LibraryDocument; onRemove: () => void }) {
	const [open, setOpen] = useState(false);
	const lessonsId = useId();
	const { reread } = useLibraryWrites();
	const { title, url, failure } = document;
	return (
		<li className="px-4 py-3">
			<div className="flex flex-wrap items-start gap-x-4 gap-y-2">
				<div className="min-w-0 flex-1 basis-64">
					<p className="text-sm font-medium break-words">{title}</p>
					{url && url !== title && (
						<a
							href={url}
							target="_blank"
							rel="noopener noreferrer"
							className="block truncate text-xs text-muted-foreground hover:underline"
						>
							{url}
						</a>
					)}
					{failure && <p className="mt-1 text-sm text-pretty text-muted-foreground">{FAILURES[failure]()}</p>}
				</div>
				<div className="flex shrink-0 items-center gap-2">
					<DocumentStatusPill document={document} />
					{document.points > 0 && (
						<Button
							variant="ghost"
							size="sm"
							aria-label={m.show_lessons_from({ title })}
							aria-expanded={open}
							aria-controls={lessonsId}
							onClick={() => setOpen(!open)}
						>
							{m.count_lessons({ count: document.points })}
						</Button>
					)}
					{document.status === "failed" && (
						<Button variant="outline" size="sm" disabled={reread.isPending} onClick={() => reread.mutate(document.id)}>
							{m.try_again()}
						</Button>
					)}
					<Button variant="ghost" size="icon-xs" aria-label={m.remove_document_named({ title })} onClick={onRemove}>
						<IconX />
					</Button>
				</div>
			</div>
			<div id={lessonsId} className={open ? "mt-2 border-t" : "hidden"}>
				{open && <Lessons documentId={document.id} />}
			</div>
		</li>
	);
}

function RemoveDialog({ document, onClose }: { document: LibraryDocument; onClose: () => void }) {
	const { remove } = useLibraryWrites();
	const errorMessage = useWriteErrorMessage();
	return (
		<ConfirmDialog
			open
			onClose={onClose}
			onConfirm={() => remove.mutate(document.id, { onSuccess: onClose })}
			title={m.remove_document_title()}
			confirmLabel={m.remove_document()}
			pending={remove.isPending}
			error={remove.error && errorMessage(remove.error, m.couldnt_remove())}
		>
			{m.remove_document_detail({ title: document.title })}
		</ConfirmDialog>
	);
}

function Documents() {
	const { data: documents, error, refetch } = useLibrary();
	const [removing, setRemoving] = useState<LibraryDocument | null>(null);
	if (error) return <LoadFailed onRetry={() => refetch()} />;
	if (!documents) return <Skeleton className="h-48 w-full rounded-lg" />;
	if (documents.length === 0) {
		return (
			<EmptyState icon={IconBooks} title={m.library_empty()}>
				{m.library_empty_detail()}
			</EmptyState>
		);
	}
	return (
		<Section flush title={m.documents()}>
			<ul className="divide-y border-t">
				{documents.map((document) => (
					<DocumentRow key={document.id} document={document} onRemove={() => setRemoving(document)} />
				))}
			</ul>
			{removing && <RemoveDialog document={removing} onClose={() => setRemoving(null)} />}
		</Section>
	);
}

export function LibraryScreen() {
	return (
		<PageHeader title={m.library()} subtitle={m.library_subtitle()}>
			<div className="space-y-4">
				<AddResearch />
				<Documents />
			</div>
		</PageHeader>
	);
}
