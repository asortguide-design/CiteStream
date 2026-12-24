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
import type { ReactNode } from "react";
import { WriteErrorMessage } from "@/components/write-error-message";
import { m } from "@/paraglide/messages";

export function FormError({ message }: { message: string | null }) {
	if (!message) return null;
	return (
		<p role="alert" className="text-sm text-negative">
			<WriteErrorMessage message={message} />
		</p>
	);
}

export function ConfirmDialog({
	open,
	onClose,
	onConfirm,
	title,
	children,
	confirmLabel,
	cancelLabel = m.cancel(),
	pending,
	error,
}: {
	open: boolean;
	onClose: () => void;
	onConfirm: () => void;
	title: string;
	children: ReactNode;
	confirmLabel: string;
	cancelLabel?: string;
	pending: boolean;
	error: string | null;
}) {
	return (
		<Dialog open={open} onOpenChange={(next) => !next && !pending && onClose()}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{children}</DialogDescription>
				</DialogHeader>
				<FormError message={error} />
				<DialogFooter>
					<Button variant="outline" onClick={onClose} disabled={pending}>
						{cancelLabel}
					</Button>
					<Button variant="destructive" onClick={onConfirm} disabled={pending}>
						{pending && <Spinner className="size-3.5" />}
						{confirmLabel}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
