import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBrandId } from "@/hooks/use-brand-id";
import type { OutreachStatus } from "@/lib/outreach-board";
import {
	addTargetFn,
	deleteTargetFn,
	draftPitchFn,
	listPagesToWinFn,
	listTargetsFn,
	setTargetStatusFn,
	updateTargetFn,
} from "@/server/outreach";
import type { Target, TargetFields } from "@/server/outreach-core";

const outreachKeys = {
	pages: (brandId: string) => ["outreach", brandId, "pages"] as const,
	targets: (brandId: string) => ["outreach", brandId, "targets"] as const,
};

export function usePagesToWin() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: outreachKeys.pages(brandId),
		queryFn: () => listPagesToWinFn({ data: { brandId } }),
		staleTime: 5 * 60_000,
	});
}

export function useTargets() {
	const brandId = useBrandId();
	return useQuery({ queryKey: outreachKeys.targets(brandId), queryFn: () => listTargetsFn({ data: { brandId } }) });
}

function useTargetMutation<Input, Output>(mutationFn: (brandId: string, input: Input) => Promise<Output>) {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: Input) => mutationFn(brandId, input),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: outreachKeys.targets(brandId) }),
	});
}

export const useAddTarget = () =>
	useTargetMutation((brandId, page: { url: string; title: string | null }) =>
		addTargetFn({ data: { brandId, ...page } }),
	);

export const useUpdateTarget = (targetId: string) =>
	useTargetMutation((brandId, fields: TargetFields) => updateTargetFn({ data: { brandId, targetId, fields } }));

export const useDeleteTarget = () =>
	useTargetMutation((brandId, targetId: string) => deleteTargetFn({ data: { brandId, targetId } }));

export function useDraftPitch(targetId: string) {
	const brandId = useBrandId();
	return useMutation({
		mutationFn: (context: { contactName: string | null; notes: string }) =>
			draftPitchFn({ data: { brandId, targetId, ...context } }),
	});
}

export function useSetTargetStatus() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	const queryKey = outreachKeys.targets(brandId);
	const show = (targetId: string, status: OutreachStatus) =>
		queryClient.setQueryData<Target[]>(queryKey, (targets) =>
			targets?.map((target) => (target.id === targetId ? { ...target, status } : target)),
		);
	return useMutation({
		mutationFn: ({ targetId, status }: { targetId: string; status: OutreachStatus }) =>
			setTargetStatusFn({ data: { brandId, targetId, status } }),
		onMutate: async ({ targetId, status }) => {
			await queryClient.cancelQueries({ queryKey });
			const previous = queryClient.getQueryData<Target[]>(queryKey)?.find((target) => target.id === targetId)?.status;
			show(targetId, status);
			return { previous };
		},
		onError: (_error, { targetId }, context) => {
			if (context?.previous) show(targetId, context.previous);
		},
		onSettled: () => queryClient.invalidateQueries({ queryKey }),
	});
}
