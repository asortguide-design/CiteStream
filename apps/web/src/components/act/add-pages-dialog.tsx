import { CONTENT_FORMATS, type ContentFormat, MAX_QUEUED_PAGES } from "@workspace/lib/content/formats";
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
import { Textarea } from "@workspace/ui/components/textarea";
import { useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { Field, SelectField } from "@/components/act/field";
import { FORMAT_LABELS } from "@/components/act/labels";
import { PromptPicker } from "@/components/act/prompt-picker";
import { useAutopilotWrites } from "@/hooks/use-autopilot";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";

type Choice = ContentFormat | "auto";

export function AddPagesDialog({
	waiting,
	pagesPerDay,
	onClose,
}: {
	waiting: number;
	pagesPerDay: number;
	onClose: () => void;
}) {
	const [promptIds, setPromptIds] = useState<string[]>([]);
	const [format, setFormat] = useState<Choice>("auto");
	const [note, setNote] = useState("");
	const { queue } = useAutopilotWrites();
	const errorMessage = useWriteErrorMessage();
	const add = () =>
		queue.mutate(
			{ promptIds, format: format === "auto" ? null : format, note },
			{ onSuccess: ({ added }) => added > 0 && onClose() },
		);

	return (
		<Dialog open onOpenChange={(open) => !open && !queue.isPending && onClose()}>
			<DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{m.add_pages()}</DialogTitle>
					<DialogDescription>{m.add_pages_detail()}</DialogDescription>
				</DialogHeader>
				<PromptPicker
					label={m.questions_to_write()}
					selected={promptIds}
					onChange={setPromptIds}
					max={MAX_QUEUED_PAGES - waiting}
				/>
				<SelectField<Choice>
					label={m.content_format()}
					value={format}
					options={[
						{ value: "auto", label: m.choose_format_for_me() },
						...CONTENT_FORMATS.map((value) => ({ value, label: FORMAT_LABELS[value]() })),
					]}
					onChange={setFormat}
				/>
				<Field label={m.note_for_pages()} help={m.note_for_pages_help()}>
					{(id) => <Textarea id={id} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />}
				</Field>
				<FormError message={queue.error && errorMessage(queue.error, m.that_didnt_work())} />
				<p role="status" className="text-sm text-pretty text-muted-foreground empty:hidden">
					{queue.data?.added === 0
						? m.already_in_plan()
						: promptIds.length > 0 &&
							m.pages_days_estimate({ days: Math.ceil((waiting + promptIds.length) / pagesPerDay) })}
				</p>
				<DialogFooter>
					<Button variant="outline" onClick={onClose} disabled={queue.isPending}>
						{m.cancel()}
					</Button>
					<Button onClick={add} disabled={queue.isPending || promptIds.length === 0}>
						{queue.isPending && <Spinner className="size-3.5" />}
						{m.add_count_pages({ count: Math.max(promptIds.length, 1) })}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
