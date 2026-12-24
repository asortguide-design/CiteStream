import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ContentFormat } from "@workspace/lib/content/formats";
import { useBrandId } from "@/hooks/use-brand-id";
import {
	checkWordpressFn,
	countFactsFn,
	createDraftFn,
	deleteDraftFn,
	getDraftFn,
	listDraftsFn,
	publishDraftFn,
	sendToWordpressFn,
	setDraftFormatFn,
	setDraftStatusFn,
} from "@/server/content";
import type { DraftInput } from "@/server/content-core";

const draftKeys = {
	all: (brandId: string) => ["content-drafts", brandId] as const,
	list: (brandId: string) => [...draftKeys.all(brandId), "list"] as const,
	detail: (brandId: string, draftId: string) => [...draftKeys.all(brandId), draftId] as const,
};

export function useDraftList() {
	const brandId = useBrandId();
	return useQuery({ queryKey: draftKeys.list(brandId), queryFn: () => listDraftsFn({ data: { brandId } }) });
}

/** Never cached past the editor: opening an old copy would make the first save look like a conflict. */
export function useDraft(draftId: string) {
	const brandId = useBrandId();
	return useQuery({
		queryKey: draftKeys.detail(brandId, draftId),
		queryFn: () => getDraftFn({ data: { brandId, draftId } }),
		gcTime: 0,
		refetchOnWindowFocus: false,
	});
}

export function useFactCount() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: [...draftKeys.all(brandId), "fact-count"],
		queryFn: () => countFactsFn({ data: { brandId } }),
	});
}

function useDraftMutation<Input, Output>(mutationFn: (brandId: string, input: Input) => Promise<Output>) {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: Input) => mutationFn(brandId, input),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: draftKeys.all(brandId) });
			queryClient.invalidateQueries({ queryKey: ["brand-actions", brandId] });
		},
	});
}

export const useCreateDraft = () =>
	useDraftMutation((brandId, input: DraftInput & { mode: "blank" | "generate" }) =>
		createDraftFn({ data: { brandId, ...input } }),
	);

export const useSetDraftStatus = (draftId: string) =>
	useDraftMutation((brandId, status: "draft" | "review") => setDraftStatusFn({ data: { brandId, draftId, status } }));

export const useSetDraftFormat = (draftId: string) =>
	useDraftMutation((brandId, format: ContentFormat) => setDraftFormatFn({ data: { brandId, draftId, format } }));

export const usePublishDraft = (draftId: string) =>
	useDraftMutation((brandId, input: { url: string; finishAction: boolean }) =>
		publishDraftFn({ data: { brandId, draftId, ...input } }),
	);

export const useSendToWordpress = (draftId: string) =>
	useDraftMutation((brandId, _: void) => sendToWordpressFn({ data: { brandId, draftId } }));

export const useCheckWordpress = (draftId: string) =>
	useDraftMutation((brandId, _: void) => checkWordpressFn({ data: { brandId, draftId } }));

export const useDeleteDraft = () =>
	useDraftMutation((brandId, draftId: string) => deleteDraftFn({ data: { brandId, draftId } }));
