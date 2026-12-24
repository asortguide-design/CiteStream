import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Autosaver, type SaveState } from "@/lib/autosaver";

/** Saves as the text changes, and once more when the tab is hidden or the editor closes. */
export function useAutosave<T>(version: string, save: ConstructorParameters<typeof Autosaver<T>>[0]["save"]) {
	const queryClient = useQueryClient();
	const [state, setState] = useState<SaveState>("saved");
	const [saver] = useState(() => new Autosaver<T>({ version, save, onState: setState }));

	useEffect(() => {
		const onHide = () => {
			if (document.visibilityState === "hidden") saver.flush();
		};
		document.addEventListener("visibilitychange", onHide);
		return () => {
			document.removeEventListener("visibilitychange", onHide);
			saver.flush().finally(() => {
				saver.stop();
				queryClient.invalidateQueries({ queryKey: ["content-drafts"] });
			});
		};
	}, [saver, queryClient]);

	return { state, saver };
}
