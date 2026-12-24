import { useCallback } from "react";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { READ_ONLY_ERROR, READ_ONLY_MESSAGE } from "@/lib/read-only-errors";
import { m } from "@/paraglide/messages";

export const readOnlyRefused = () => m.edits_are_not_allowed();

function isReadOnlyRefusal(message: string): boolean {
	return message.includes(READ_ONLY_MESSAGE) || message.includes(READ_ONLY_ERROR);
}

export function useWriteErrorMessage(): (error: unknown, fallback: string) => string {
	const readOnly = useDeploymentFeatures()?.readOnly ?? false;

	return useCallback(
		(error: unknown, fallback: string) => {
			// A dropped connection is the browser's own TypeError, which says nothing useful to a reader.
			const message = error instanceof Error && !(error instanceof TypeError) ? error.message : "";
			if (isReadOnlyRefusal(message)) return readOnlyRefused();
			if (message) return message;
			return readOnly ? readOnlyRefused() : fallback;
		},
		[readOnly],
	);
}
