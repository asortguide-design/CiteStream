import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	addDocumentFn,
	documentPointsFn,
	listDocumentsFn,
	removeDocumentFn,
	removePointFn,
	rereadDocumentFn,
} from "@/server/library";

const libraryKey = ["library"] as const;
const pointsKey = (id: string) => [...libraryKey, "points", id] as const;

export function useLibrary() {
	return useQuery({
		queryKey: [...libraryKey, "documents"],
		queryFn: () => listDocumentsFn(),
		// The worker is reading while any document is unfinished.
		refetchInterval: ({ state }) =>
			state.data?.some(({ status }) => status === "waiting" || status === "reading") ? 10_000 : false,
	});
}

export function useDocumentPoints(id: string) {
	return useQuery({ queryKey: pointsKey(id), queryFn: () => documentPointsFn({ data: { id } }) });
}

export function useLibraryWrites() {
	const queryClient = useQueryClient();
	const onSuccess = () => queryClient.invalidateQueries({ queryKey: libraryKey });
	return {
		add: useMutation({
			mutationFn: (document: { title: string; text: string } | { url: string }) => addDocumentFn({ data: document }),
			onSuccess,
		}),
		reread: useMutation({ mutationFn: (id: string) => rereadDocumentFn({ data: { id } }), onSuccess }),
		remove: useMutation({ mutationFn: (id: string) => removeDocumentFn({ data: { id } }), onSuccess }),
		removePoint: useMutation({ mutationFn: (id: string) => removePointFn({ data: { id } }), onSuccess }),
	};
}
