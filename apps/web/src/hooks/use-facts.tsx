import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBrandId } from "@/hooks/use-brand-id";
import type { FindingStatus } from "@/lib/fact-check";
import type { FactDraft } from "@/lib/facts";
import { checkAnswersFn, getFactCheckFn, reviewFindingsFn } from "@/server/fact-check-fn";
import { addFactsFn, deleteFactFn, getFactsFn, updateFactFn } from "@/server/facts-fn";

const factKeys = {
	all: (brandId: string) => ["brand-facts", brandId] as const,
	list: (brandId: string) => [...factKeys.all(brandId), "list"] as const,
	check: (brandId: string) => [...factKeys.all(brandId), "check"] as const,
};

export const factsQuery = (brandId: string) => ({
	queryKey: factKeys.list(brandId),
	queryFn: () => getFactsFn({ data: { brandId } }),
	staleTime: 30_000,
});

export function useFacts() {
	return useQuery(factsQuery(useBrandId()));
}

export type FactChange =
	| { type: "add"; facts: FactDraft[] }
	| { type: "edit"; factId: string; fact: FactDraft }
	| { type: "delete"; factId: string };

/** Any change to the facts also changes which answers count as checked. */
export function useChangeFacts() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (change: FactChange) => {
			if (change.type === "add") await addFactsFn({ data: { brandId, facts: change.facts } });
			if (change.type === "edit") await updateFactFn({ data: { brandId, factId: change.factId, fact: change.fact } });
			if (change.type === "delete") await deleteFactFn({ data: { brandId, factId: change.factId } });
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: factKeys.all(brandId) }),
	});
}

export function useFactCheck() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: factKeys.check(brandId),
		queryFn: () => getFactCheckFn({ data: { brandId } }),
		staleTime: 30_000,
	});
}

export function useCheckAnswers() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => checkAnswersFn({ data: { brandId } }),
		onSettled: () => queryClient.invalidateQueries({ queryKey: factKeys.check(brandId) }),
	});
}

export function useReviewFindings() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (review: { findingIds: string[]; status: FindingStatus }) =>
			reviewFindingsFn({ data: { brandId, ...review } }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: factKeys.check(brandId) }),
	});
}
