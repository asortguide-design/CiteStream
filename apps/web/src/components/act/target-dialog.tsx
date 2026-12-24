import { Button, buttonVariants } from "@workspace/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Spinner } from "@workspace/ui/components/spinner";
import { Textarea } from "@workspace/ui/components/textarea";
import { type FormEvent, useState } from "react";
import { ConfirmDialog, FormError } from "@/components/act/confirm-dialog";
import { useDiscardGuard } from "@/components/act/discard-guard";
import { Field } from "@/components/act/field";
import { formatRate, OUTREACH_LABELS } from "@/components/act/labels";
import { AddToBoard } from "@/components/add-to-board";
import {
	useDeleteTarget,
	useDraftPitch,
	usePagesToWin,
	useSetTargetStatus,
	useUpdateTarget,
} from "@/hooks/use-outreach";
import { findGaps } from "@/lib/content-text";
import type { Lift } from "@/lib/lift";
import { mailtoHref } from "@/lib/outreach-board";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { Target } from "@/server/outreach-core";

const formOf = (target: Target) => ({
	contactName: target.contactName ?? "",
	contactEmail: target.contactEmail ?? "",
	notes: target.notes,
	pitchSubject: target.pitchSubject ?? "",
	pitchBody: target.pitchBody ?? "",
});

type Form = ReturnType<typeof formOf>;

function standingText(standing: Lift): string {
	if (standing.kind === "measured") {
		return m.page_named_since({
			since: formatRate(standing.since),
			before: formatRate(standing.before),
			count: standing.answers,
		});
	}
	if (standing.kind === "no-baseline" && standing.since !== null) {
		return m.page_named_no_before({ since: formatRate(standing.since), count: standing.answers });
	}
	return m.page_too_early({ count: standing.kind === "no-prompts" ? 0 : standing.answers });
}

function PitchActions({ target, form }: { target: Target; form: Form }) {
	const [message, setMessage] = useState("");
	const [opened, setOpened] = useState(false);
	const { mutate: setStatus, isPending } = useSetTargetStatus();
	const pitch = { subject: form.pitchSubject, body: form.pitchBody };
	const gaps = findGaps(`${pitch.subject}\n${pitch.body}`).length;
	if (!pitch.body.trim()) return null;

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(`${pitch.subject}\n\n${pitch.body}`.trim());
			setMessage(m.copied_to_clipboard());
		} catch {
			setMessage(m.couldnt_copy());
		}
	};

	return (
		<div className="space-y-2">
			{gaps > 0 && <p className="text-sm text-caution">{m.fill_gaps_first({ count: gaps })}</p>}
			<div className="flex flex-wrap items-center gap-2">
				<Button type="button" variant="outline" size="sm" onClick={copy}>
					{m.copy_pitch()}
				</Button>
				<a
					href={mailtoHref({ to: form.contactEmail, ...pitch })}
					onClick={() => setOpened(true)}
					className={buttonVariants({ variant: "outline", size: "sm" })}
				>
					{m.open_in_email()}
				</a>
				<span role="status" className="text-sm text-muted-foreground">
					{message}
				</span>
			</div>
			{opened && target.status === "shortlisted" && (
				<p className="flex flex-wrap items-center gap-2 text-sm">
					{m.did_you_send_it()}
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={isPending}
						onClick={() => setStatus({ targetId: target.id, status: "contacted" })}
					>
						{m.mark_contacted()}
					</Button>
				</p>
			)}
		</div>
	);
}

function PitchSection({ target, form, set }: { target: Target; form: Form; set: (patch: Partial<Form>) => void }) {
	const { mutate: write, isPending, error } = useDraftPitch(target.id);
	const errorMessage = useWriteErrorMessage();
	const [replaced, setReplaced] = useState<Partial<Form> | null>(null);
	const hasPitch = form.pitchBody.trim() !== "";

	const writeWithAi = () =>
		write(
			{ contactName: form.contactName, notes: form.notes },
			{
				onSuccess: ({ subject, body }) => {
					setReplaced(hasPitch ? { pitchSubject: form.pitchSubject, pitchBody: form.pitchBody } : null);
					set({ pitchSubject: subject, pitchBody: body });
				},
			},
		);

	return (
		<section aria-label={m.pitch()} className="grid min-w-0 gap-3 border-t pt-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h3 className="text-[0.9375rem] font-semibold">{m.pitch()}</h3>
				<div className="flex items-center gap-2">
					{replaced && (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() => {
								set(replaced);
								setReplaced(null);
							}}
						>
							{m.undo_pitch()}
						</Button>
					)}
					<Button type="button" variant="outline" size="sm" onClick={writeWithAi} disabled={isPending}>
						{isPending && <Spinner className="size-3.5" />}
						{isPending ? m.writing_pitch() : hasPitch ? m.rewrite_pitch() : m.write_pitch()}
					</Button>
				</div>
			</div>
			<FormError message={error && errorMessage(error, m.couldnt_write_pitch())} />
			<Field label={m.pitch_subject()}>
				{(id) => (
					<Input
						id={id}
						maxLength={300}
						value={form.pitchSubject}
						onChange={(event) => set({ pitchSubject: event.target.value })}
					/>
				)}
			</Field>
			<Field label={m.pitch_message()} help={m.pitch_help()}>
				{(id) => (
					<Textarea
						id={id}
						maxLength={10_000}
						className="max-h-72 min-h-32"
						value={form.pitchBody}
						onChange={(event) => set({ pitchBody: event.target.value })}
					/>
				)}
			</Field>
			<PitchActions target={target} form={form} />
		</section>
	);
}

export function TargetDialog({ target, onClose }: { target: Target; onClose: () => void }) {
	const [initial] = useState(() => formOf(target));
	const [form, setForm] = useState(initial);
	const [removing, setRemoving] = useState(false);
	const { mutate: save, isPending, error } = useUpdateTarget(target.id);
	const { mutate: remove, isPending: isRemoving, error: removeError } = useDeleteTarget();
	const { data: pages } = usePagesToWin();
	const errorMessage = useWriteErrorMessage();
	const { requestClose, guard } = useDiscardGuard(JSON.stringify(form) !== JSON.stringify(initial), onClose);
	const set = (patch: Partial<Form>) => setForm((current) => ({ ...current, ...patch }));
	const title = target.pageTitle ?? target.domain;

	const submit = (event: FormEvent) => {
		event.preventDefault();
		save(form, { onSuccess: onClose });
	};

	return (
		<Dialog open onOpenChange={(open) => !open && !isPending && requestClose()}>
			<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
				<form onSubmit={submit} className="grid min-w-0 gap-4">
					<DialogHeader>
						<DialogTitle className="pr-6 leading-snug">{title}</DialogTitle>
						<DialogDescription>
							{OUTREACH_LABELS[target.status]()}.{" "}
							<a
								href={target.url}
								target="_blank"
								rel="noopener noreferrer"
								className="break-all underline underline-offset-4"
							>
								{target.url}
							</a>
						</DialogDescription>
					</DialogHeader>
					<div className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-sm">
						<p className="min-w-0 flex-1 basis-64 text-pretty">{standingText(target.standing)}</p>
						<AddToBoard
							item={{
								title: m.pitch_page_action({ title }),
								detail: target.url,
								category: "outreach",
								source: "outreach",
								sourceKey: `outreach:${target.url}`,
								promptIds: pages?.find((page) => page.url === target.url)?.promptIds,
							}}
						/>
					</div>
					<div className="grid gap-3 sm:grid-cols-2">
						<Field label={m.contact_name()}>
							{(id) => (
								<Input
									id={id}
									maxLength={200}
									value={form.contactName}
									onChange={(event) => set({ contactName: event.target.value })}
								/>
							)}
						</Field>
						<Field label={m.contact_email()}>
							{(id) => (
								<Input
									id={id}
									type="email"
									maxLength={320}
									value={form.contactEmail}
									onChange={(event) => set({ contactEmail: event.target.value })}
								/>
							)}
						</Field>
					</div>
					<Field label={m.outreach_notes()}>
						{(id) => (
							<Textarea
								id={id}
								maxLength={4000}
								className="max-h-40"
								value={form.notes}
								onChange={(event) => set({ notes: event.target.value })}
							/>
						)}
					</Field>
					<PitchSection target={target} form={form} set={set} />
					<FormError message={error && errorMessage(error, m.couldnt_save_target())} />
					<DialogFooter>
						<Button
							type="button"
							variant="ghost"
							className="text-negative sm:mr-auto"
							onClick={() => setRemoving(true)}
							disabled={isPending}
						>
							{m.remove_from_pipeline()}
						</Button>
						<Button type="button" variant="outline" onClick={requestClose} disabled={isPending}>
							{m.cancel()}
						</Button>
						<Button type="submit" disabled={isPending}>
							{isPending && <Spinner className="size-3.5" />}
							{m.save()}
						</Button>
					</DialogFooter>
				</form>
				{guard}
				<ConfirmDialog
					open={removing}
					onClose={() => setRemoving(false)}
					onConfirm={() => remove(target.id, { onSuccess: onClose })}
					title={m.remove_target_title()}
					confirmLabel={m.remove()}
					pending={isRemoving}
					error={removeError && errorMessage(removeError, m.couldnt_delete())}
				>
					{m.remove_target_detail({ title })}
				</ConfirmDialog>
			</DialogContent>
		</Dialog>
	);
}
