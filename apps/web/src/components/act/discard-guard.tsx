import { type ReactNode, useState } from "react";
import { ConfirmDialog } from "@/components/act/confirm-dialog";
import { m } from "@/paraglide/messages";

/** Closes a form at once when nothing would be lost, and asks first when something would. */
export function useDiscardGuard(isDirty: boolean, onClose: () => void): { requestClose: () => void; guard: ReactNode } {
	const [asking, setAsking] = useState(false);
	return {
		requestClose: () => (isDirty ? setAsking(true) : onClose()),
		guard: (
			<ConfirmDialog
				open={asking}
				onClose={() => setAsking(false)}
				onConfirm={onClose}
				title={m.discard_changes_title()}
				cancelLabel={m.keep_editing()}
				confirmLabel={m.discard_changes()}
				pending={false}
				error={null}
			>
				{m.unsaved_edits_detail()}
			</ConfirmDialog>
		),
	};
}
