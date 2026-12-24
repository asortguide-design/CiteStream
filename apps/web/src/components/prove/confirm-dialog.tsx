import { Button } from "@workspace/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { type ReactNode, useState } from "react";
import { WriteErrorMessage } from "@/components/write-error-message";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";

/** Stays open with the reason when the action fails. */
export function ConfirmDialog({
	open,
	onOpenChange,
	title,
	description,
	confirmLabel,
	onConfirm,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description: ReactNode;
	confirmLabel: string;
	onConfirm: () => Promise<unknown>;
	children?: ReactNode;
}) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const writeError = useWriteErrorMessage();

	const confirm = async () => {
		setBusy(true);
		setError("");
		try {
			await onConfirm();
			onOpenChange(false);
		} catch (e) {
			setError(writeError(e, m.that_didnt_work()));
		} finally {
			setBusy(false);
		}
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (busy) return;
				setError("");
				onOpenChange(next);
			}}
		>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>
				{children}
				{error && (
					<p role="alert" className="text-sm text-negative">
						<WriteErrorMessage message={error} />
					</p>
				)}
				<DialogFooter>
					<Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
						{m.cancel()}
					</Button>
					<Button variant="destructive" onClick={confirm} disabled={busy}>
						{confirmLabel}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
