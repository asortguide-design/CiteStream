import { IconChevronLeft, IconDots } from "@tabler/icons-react";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { CONTENT_FORMATS } from "@workspace/lib/content/formats";
import { Button } from "@workspace/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useDeferredValue, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/act/confirm-dialog";
import { citationText, StatusPill } from "@/components/act/draft-list";
import { SelectField } from "@/components/act/field";
import { CONTENT_STATUS_LABELS, FORMAT_LABELS } from "@/components/act/labels";
import { usePromptNames } from "@/components/act/prompt-picker";
import { PublishDialog } from "@/components/act/publish-dialog";
import { Readiness } from "@/components/act/readiness";
import { WordpressPanel } from "@/components/act/wordpress-panel";
import { BrandPromptLink } from "@/components/brand-prompt-link";
import { EmptyState, LoadFailed, Section } from "@/components/kit";
import { ResponseMarkdown } from "@/components/response-markdown";
import { useAutosave } from "@/hooks/use-autosave";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useDeleteDraft, useDraft, useSetDraftFormat, useSetDraftStatus } from "@/hooks/use-drafts";
import { useBrandParams } from "@/hooks/use-route-params";
import type { SaveState } from "@/lib/autosaver";
import {
	copyHtml,
	downloadFile,
	pageDocument,
	pageHtml,
	pageMarkdown,
	pageSlug,
	pageWithFrontMatter,
} from "@/lib/content-export";
import { checkReadiness, countWords, findGaps } from "@/lib/content-text";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { saveDraftFn } from "@/server/content";
import type { Draft } from "@/server/content-core";

const SAVE_TEXT: Record<Exclude<SaveState, "conflict">, () => string> = {
	saved: m.all_changes_saved,
	unsaved: m.changes_not_saved_yet,
	saving: m.saving,
	failed: m.save_failed_retrying,
};

function BackToDrafts() {
	const params = useBrandParams();
	return (
		<Link
			to="/app/org/$org/brand/$brand/content"
			params={params}
			className="-ml-1 inline-flex items-center gap-0.5 text-sm text-muted-foreground hover:text-foreground"
		>
			<IconChevronLeft className="size-4" />
			{m.back_to_drafts()}
		</Link>
	);
}

function ExportMenu({
	title,
	body,
	language,
	onDelete,
}: {
	title: string;
	body: string;
	language: string;
	onDelete: () => void;
}) {
	const [message, setMessage] = useState("");
	const copy = async (write: () => Promise<void>) => {
		setMessage("");
		try {
			await write();
			setMessage(m.copied_to_clipboard());
		} catch {
			setMessage(m.couldnt_copy());
		}
	};
	return (
		<>
			<span role="status" className="text-sm text-muted-foreground">
				{message}
			</span>
			<DropdownMenu>
				<DropdownMenuTrigger render={<Button variant="outline">{m.copy_as()}</Button>} />
				<DropdownMenuContent align="end" className="w-64">
					<DropdownMenuItem onClick={() => copy(() => navigator.clipboard.writeText(pageMarkdown(title, body)))}>
						{m.copy_markdown()}
					</DropdownMenuItem>
					<DropdownMenuItem onClick={() => copy(async () => copyHtml(await pageHtml(title, body)))}>
						{m.copy_html()}
					</DropdownMenuItem>
					<DropdownMenuItem
						onClick={async () =>
							downloadFile(`${pageSlug(title)}.html`, "text/html", await pageDocument(title, body, language))
						}
					>
						{m.download_html()}
					</DropdownMenuItem>
					<DropdownMenuItem
						onClick={() =>
							downloadFile(
								`${pageSlug(title)}.md`,
								"text/markdown",
								pageWithFrontMatter(title, body, new Date().toLocaleDateString("en-CA")),
							)
						}
					>
						{m.download_md()}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			<DropdownMenu>
				<DropdownMenuTrigger
					render={
						<Button variant="ghost" size="icon">
							<IconDots />
							<span className="sr-only">{m.more_options()}</span>
						</Button>
					}
				/>
				<DropdownMenuContent align="end" className="w-44">
					<DropdownMenuItem variant="destructive" onClick={onDelete}>
						{m.delete_draft()}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</>
	);
}

function ConflictNotice({ onLoadOther, onKeepMine }: { onLoadOther: () => void; onKeepMine: () => void }) {
	return (
		<div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border bg-caution-soft px-4 py-3 text-sm">
			<p className="min-w-0 flex-1 basis-64 text-pretty">
				<span className="font-medium">{m.changed_elsewhere()}</span> {m.changed_elsewhere_detail()}
			</p>
			<Button variant="outline" size="sm" onClick={onLoadOther}>
				{m.load_other_version()}
			</Button>
			<Button variant="outline" size="sm" onClick={onKeepMine}>
				{m.keep_mine()}
			</Button>
		</div>
	);
}

function LeaveDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
	return (
		<Dialog open onOpenChange={(open) => !open && onStay()}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{m.leave_without_saving_title()}</DialogTitle>
					<DialogDescription>{m.leave_without_saving_draft()}</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button variant="outline" onClick={onStay}>
						{m.stay_on_page()}
					</Button>
					<Button variant="destructive" onClick={onLeave}>
						{m.leave_without_saving()}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function BriefItem({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="min-w-0">
			<dt className="text-xs font-medium text-muted-foreground">{label}</dt>
			<dd className="mt-0.5 text-sm text-pretty">{children}</dd>
		</div>
	);
}

function Brief({ draft }: { draft: Draft }) {
	const names = usePromptNames();
	const { brief } = draft;
	return (
		<Section title={m.brief()}>
			<dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
				{draft.promptIds.length > 0 && (
					<BriefItem label={m.questions_to_answer()}>
						<ul className="space-y-0.5">
							{draft.promptIds.map((id) => (
								<li key={id}>
									<BrandPromptLink promptId={id} className="hover:underline">
										{names?.get(id) ?? m.untitled_prompt()}
									</BrandPromptLink>
								</li>
							))}
						</ul>
					</BriefItem>
				)}
				{brief?.audience && <BriefItem label={m.brief_audience()}>{brief.audience}</BriefItem>}
				{brief?.angle && <BriefItem label={m.brief_angle()}>{brief.angle}</BriefItem>}
				{brief && brief.mustCover.length > 0 && (
					<BriefItem label={m.brief_must_cover()}>
						<ul className="list-disc pl-4 marker:text-muted-foreground">
							{brief.mustCover.map((point) => (
								<li key={point}>{point}</li>
							))}
						</ul>
					</BriefItem>
				)}
				{brief && brief.sources.length > 0 && (
					<BriefItem label={m.brief_sources()}>
						<ul className="space-y-0.5">
							{brief.sources.map((source) => (
								<li key={source.url} className="truncate">
									<a href={source.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
										{source.title || source.url}
									</a>
								</li>
							))}
						</ul>
					</BriefItem>
				)}
				{brief?.note && <BriefItem label={m.brief_note()}>{brief.note}</BriefItem>}
			</dl>
		</Section>
	);
}

function PublishedLine({ draft }: { draft: Draft }) {
	if (draft.status !== "published" || !draft.publishedUrl) return null;
	return (
		<p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg border px-4 py-2.5 text-sm">
			<span className="min-w-0 truncate">
				{m.published_at()}{" "}
				<a href={draft.publishedUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
					{draft.publishedUrl}
				</a>
			</span>
			{draft.citations && (
				<span className={draft.citations.total > 0 ? "font-medium text-positive" : "text-muted-foreground"}>
					{citationText(draft.citations)}
				</span>
			)}
		</p>
	);
}

function Settings({ draft }: { draft: Draft }) {
	const params = useBrandParams();
	const { mutate: setStatus } = useSetDraftStatus(draft.id);
	const { mutate: setFormat } = useSetDraftFormat(draft.id);
	const [publishing, setPublishing] = useState(false);
	const { data: brand } = useBrand(useBrandId());
	return (
		<Section>
			<div className="grid gap-3">
				<SelectField
					label={m.status()}
					value={draft.status}
					options={(["draft", "review", "published"] as const).map((value) => ({
						value,
						label: CONTENT_STATUS_LABELS[value](),
					}))}
					onChange={(status) => (status === "published" ? setPublishing(true) : setStatus(status))}
				/>
				<SelectField
					label={m.content_format()}
					value={draft.format}
					options={CONTENT_FORMATS.map((value) => ({ value, label: FORMAT_LABELS[value]() }))}
					onChange={(format) => setFormat(format)}
				/>
				<Button variant={draft.status === "published" ? "outline" : "default"} onClick={() => setPublishing(true)}>
					{draft.status === "published" ? m.change_address() : m.publish()}
				</Button>
				{draft.action && (
					<p className="text-xs text-pretty text-muted-foreground">
						{m.for_action()}{" "}
						<Link
							to="/app/org/$org/brand/$brand/actions"
							params={params}
							search={{ action: draft.action.id }}
							className="text-foreground underline underline-offset-4"
						>
							{draft.action.title}
						</Link>
					</p>
				)}
			</div>
			{publishing && (
				<PublishDialog draft={draft} website={brand?.website ?? "https://"} onClose={() => setPublishing(false)} />
			)}
		</Section>
	);
}

type Pane = "write" | "preview";

function PaneTabs({ pane, onChange }: { pane: Pane; onChange: (pane: Pane) => void }) {
	return (
		<fieldset className="grid grid-cols-2 rounded-lg bg-muted p-0.5 text-sm md:hidden">
			<legend className="sr-only">{m.preview()}</legend>
			{(["write", "preview"] as const).map((value) => (
				<button
					key={value}
					type="button"
					aria-pressed={pane === value}
					onClick={() => onChange(value)}
					className={cn(
						"rounded-md py-2",
						pane === value ? "bg-background font-medium shadow-sm" : "text-muted-foreground",
					)}
				>
					{value === "write" ? m.write() : m.preview()}
				</button>
			))}
		</fieldset>
	);
}

function Editor({ draft, onReload }: { draft: Draft; onReload: () => void }) {
	const brandId = useBrandId();
	const navigate = useNavigate();
	const { data: brand } = useBrand(brandId);
	const names = usePromptNames();
	const [title, setTitle] = useState(draft.title);
	const [body, setBody] = useState(draft.body);
	const [pane, setPane] = useState<Pane>("write");
	const [deleting, setDeleting] = useState(false);
	const source = useRef<HTMLTextAreaElement>(null);
	const { mutate: remove, isPending: isDeleting, error: deleteError } = useDeleteDraft();
	const errorMessage = useWriteErrorMessage();
	const { state, saver } = useAutosave<{ title: string; body: string }>(draft.version, (text, version) =>
		saveDraftFn({
			data: {
				brandId,
				draftId: draft.id,
				title: text.title.trim() || m.untitled_draft(),
				body: text.body,
				version,
			},
		}),
	);
	const blocker = useBlocker({
		shouldBlockFn: async () => !(await saver.flush()),
		enableBeforeUnload: () => saver.current !== "saved",
		withResolver: true,
	});

	const previewed = useDeferredValue(body);
	const questions = draft.promptIds.flatMap((id) => names?.get(id) ?? []);
	const checks = checkReadiness({
		body: previewed,
		format: draft.format,
		questions: questions.length > 0 ? questions : [title],
		website: brand?.website ?? "",
	});
	const gaps = findGaps(body);

	const edit = (text: { title: string; body: string }) => {
		setTitle(text.title);
		setBody(text.body);
		saver.change(text);
	};

	const goToNextGap = () => {
		setPane("write");
		requestAnimationFrame(() => {
			const field = source.current;
			const next = gaps.find((gap) => gap.start >= (field?.selectionEnd ?? 0)) ?? gaps[0];
			if (!field || !next) return;
			field.focus();
			field.setSelectionRange(next.start, next.end);
			const line = body.slice(0, next.start).split("\n").length;
			field.scrollTop = (field.scrollHeight * line) / body.split("\n").length - field.clientHeight / 2;
		});
	};

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<BackToDrafts />
				<div className="flex flex-wrap items-center justify-end gap-2">
					{state !== "conflict" && (
						<span
							role="status"
							className={cn("mr-1 text-sm", state === "failed" ? "text-negative" : "text-muted-foreground")}
						>
							{SAVE_TEXT[state]()}
						</span>
					)}
					{state === "failed" && (
						<Button variant="outline" size="sm" onClick={() => saver.flush()}>
							{m.save_now()}
						</Button>
					)}
					<ExportMenu title={title} body={body} language={brand?.language ?? "en"} onDelete={() => setDeleting(true)} />
				</div>
			</div>
			{state === "conflict" && <ConflictNotice onLoadOther={onReload} onKeepMine={() => saver.overwrite()} />}
			<div className="flex items-start gap-3">
				<textarea
					rows={1}
					aria-label={m.draft_title()}
					maxLength={200}
					value={title}
					onChange={(event) => edit({ title: event.target.value.replace(/\n/g, " "), body })}
					className="field-sizing-content w-full min-w-0 flex-1 resize-none rounded-md border border-transparent bg-transparent text-2xl font-bold tracking-tight outline-none hover:border-input focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
				/>
				<span className="pt-1.5">
					<StatusPill status={draft.status} />
				</span>
			</div>
			<PublishedLine draft={draft} />
			<div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_16rem]">
				<div className="min-w-0 space-y-4">
					<PaneTabs pane={pane} onChange={setPane} />
					<div className="overflow-hidden rounded-lg border">
						<div className="grid md:grid-cols-2 md:divide-x">
							<div className={cn("flex min-w-0 flex-col", pane !== "write" && "max-md:hidden")}>
								<p className="border-b px-4 py-2 text-sm font-medium max-md:hidden">{m.write()}</p>
								<textarea
									ref={source}
									aria-label={m.draft_body()}
									value={body}
									maxLength={200_000}
									onChange={(event) => edit({ title, body: event.target.value })}
									className="h-[60vh] min-h-80 w-full resize-none bg-transparent px-4 py-3 text-base leading-relaxed outline-none focus-visible:bg-muted/40 md:h-[calc(100dvh-21rem)] md:text-sm"
								/>
							</div>
							<div className={cn("flex min-w-0 flex-col", pane !== "preview" && "max-md:hidden")}>
								<p className="border-b px-4 py-2 text-sm font-medium max-md:hidden">{m.preview()}</p>
								<section
									aria-label={m.preview()}
									className="h-[60vh] min-h-80 overflow-y-auto px-4 py-3 md:h-[calc(100dvh-21rem)]"
								>
									{previewed.trim() ? (
										<ResponseMarkdown>{previewed}</ResponseMarkdown>
									) : (
										<p className="text-sm text-muted-foreground">{m.nothing_to_preview()}</p>
									)}
								</section>
							</div>
						</div>
						<div className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t px-4 py-1.5 text-sm text-muted-foreground">
							<span className="tabular-nums">{m.count_words({ count: countWords(previewed) })}</span>
							{gaps.length > 0 && (
								<span className="flex items-center gap-2">
									{m.count_gaps_to_fill({ count: gaps.length })}
									<Button variant="outline" size="sm" onClick={goToNextGap}>
										{m.next_gap()}
									</Button>
								</span>
							)}
						</div>
					</div>
					<Brief draft={draft} />
				</div>
				<div className="grid gap-4 md:max-xl:grid-cols-2">
					<Readiness checks={checks} />
					<WordpressPanel draft={draft} gaps={gaps.length} beforeSend={() => saver.flush()} />
					<Settings draft={draft} />
				</div>
			</div>
			<ConfirmDialog
				open={deleting}
				onClose={() => setDeleting(false)}
				onConfirm={() =>
					remove(draft.id, { onSuccess: () => navigate({ to: ".", search: {}, replace: true, ignoreBlocker: true }) })
				}
				title={m.delete_draft_title()}
				confirmLabel={m.delete_draft()}
				pending={isDeleting}
				error={deleteError && errorMessage(deleteError, m.couldnt_delete())}
			>
				{m.delete_draft_detail({ title })}
			</ConfirmDialog>
			{blocker.status === "blocked" && <LeaveDialog onStay={blocker.reset} onLeave={blocker.proceed} />}
		</div>
	);
}

export function DraftEditor({ draftId }: { draftId: string }) {
	const { data: draft, error, isPending, refetch } = useDraft(draftId);
	const [reloads, setReloads] = useState(0);
	if (draft) {
		return (
			<Editor
				key={reloads}
				draft={draft}
				onReload={async () => {
					const { isSuccess } = await refetch();
					if (isSuccess) setReloads((count) => count + 1);
				}}
			/>
		);
	}
	if (isPending) return <Skeleton className="h-[32rem] w-full rounded-lg" />;
	return (
		<div className="space-y-4">
			<BackToDrafts />
			{error ? <LoadFailed onRetry={() => refetch()} /> : <EmptyState title={m.draft_not_found()} />}
		</div>
	);
}
