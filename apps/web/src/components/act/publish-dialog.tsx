import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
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
import { type FormEvent, useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { Field } from "@/components/act/field";
import { usePublishDraft } from "@/hooks/use-drafts";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { Draft } from "@/server/content-core";

export function PublishDialog({ draft, website, onClose }: { draft: Draft; website: string; onClose: () => void }) {
	const [url, setUrl] = useState(draft.publishedUrl ?? "");
	const [finishAction, setFinishAction] = useState(true);
	const { mutate: publish, isPending, error } = usePublishDraft(draft.id);
	const errorMessage = useWriteErrorMessage();
	const openAction = draft.action && draft.action.status !== "done" ? draft.action : null;

	const submit = (event: FormEvent) => {
		event.preventDefault();
		publish({ url: url.trim(), finishAction: finishAction && openAction !== null }, { onSuccess: onClose });
	};

	return (
		<Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
			<DialogContent className="sm:max-w-md">
				<form onSubmit={submit} className="grid min-w-0 gap-4">
					<DialogHeader>
						<DialogTitle>{m.publish_title()}</DialogTitle>
						<DialogDescription>{m.publish_detail()}</DialogDescription>
					</DialogHeader>
					<Field label={m.page_address()}>
						{(id) => (
							<Input
								id={id}
								type="url"
								required
								pattern="https?://.+"
								maxLength={2000}
								placeholder={website}
								value={url}
								onChange={(event) => setUrl(event.target.value)}
							/>
						)}
					</Field>
					{openAction && (
						<label htmlFor="finish-action" className="flex items-start gap-2.5 text-sm">
							<Checkbox
								id="finish-action"
								className="mt-0.5"
								checked={finishAction}
								onCheckedChange={(checked) => setFinishAction(checked)}
							/>
							<span className="text-pretty">{m.also_finish_action({ title: openAction.title })}</span>
						</label>
					)}
					<FormError message={error && errorMessage(error, m.couldnt_publish())} />
					<DialogFooter>
						<Button variant="outline" type="button" onClick={onClose} disabled={isPending}>
							{m.cancel()}
						</Button>
						<Button type="submit" disabled={isPending}>
							{isPending && <Spinner className="size-3.5" />}
							{m.publish()}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
