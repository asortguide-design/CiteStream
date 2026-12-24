import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useResolvedBrandId } from "@/hooks/use-brand-id";
import { type ActionStatus, changeStatus } from "@/lib/action-board";
import { measureLift } from "@/lib/lift";
import {
	addFindingFn,
	createActionFn,
	deleteActionFn,
	getActionKeysFn,
	getBoardFn,
	moveActionFn,
	updateActionFn,
} from "@/server/actions";
import type { ActionFields, Board, BoardAction, Finding } from "@/server/actions-core";

const actionKeys = {
	all: (brandId: string) => ["brand-actions", brandId] as const,
	board: (brandId: string) => [...actionKeys.all(brandId), "board"] as const,
	findings: (brandId: string) => [...actionKeys.all(brandId), "findings"] as const,
};

export function useBoard() {
	const brandId = useResolvedBrandId();
	return useQuery({
		queryKey: actionKeys.board(brandId ?? ""),
		queryFn: () => getBoardFn({ data: { brandId: brandId ?? "" } }),
		enabled: Boolean(brandId),
		staleTime: 30_000,
	});
}

/** Shared by every button on a page, so a list of findings costs one request. */
export function useFindingsOnBoard() {
	const brandId = useResolvedBrandId();
	return useQuery({
		queryKey: actionKeys.findings(brandId ?? ""),
		queryFn: () => getActionKeysFn({ data: { brandId: brandId ?? "" } }),
		enabled: Boolean(brandId),
		staleTime: 60_000,
	});
}

export function useAddFinding() {
	const brandId = useResolvedBrandId() ?? "";
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (finding: Finding) => addFindingFn({ data: { brandId, finding } }),
		onSuccess: ({ id }, finding) => {
			queryClient.setQueryData<Awaited<ReturnType<typeof getActionKeysFn>>>(actionKeys.findings(brandId), (known) => ({
				...known,
				[finding.sourceKey]: known?.[finding.sourceKey] ?? { id, status: "todo" },
			}));
			return queryClient.invalidateQueries({ queryKey: actionKeys.all(brandId) });
		},
	});
}

export function useSaveAction() {
	const brandId = useResolvedBrandId() ?? "";
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({ actionId, fields }: { actionId?: string; fields: ActionFields }) => {
			if (actionId) await updateActionFn({ data: { brandId, actionId, fields } });
			else await createActionFn({ data: { brandId, fields } });
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: actionKeys.all(brandId) }),
	});
}

function movedTo(action: BoardAction, status: ActionStatus): BoardAction {
	const { baseline, ...timing } = changeStatus(action, status, new Date());
	const cleared = baseline === "clear" ? { baselineVisibility: null, baselineRuns: null } : {};
	const next = { ...action, ...timing, ...cleared };
	const measured = { rate: next.baselineVisibility, runs: next.baselineRuns };
	const lift = status === "done" ? measureLift(next.promptIds.length, measured, { runs: 0, mentioned: 0 }) : null;
	return { ...next, lift };
}

const MOVE_KEY = ["move-action"];

function patchAction(queryClient: QueryClient, brandId: string, id: string, patch: (a: BoardAction) => BoardAction) {
	queryClient.setQueryData<Board>(
		actionKeys.board(brandId),
		(board) => board && { ...board, actions: board.actions.map((a) => (a.id === id ? patch(a) : a)) },
	);
}

export function useMoveAction() {
	const brandId = useResolvedBrandId() ?? "";
	const queryClient = useQueryClient();
	return useMutation({
		mutationKey: MOVE_KEY,
		mutationFn: ({ actionId, status }: { actionId: string; status: ActionStatus }) =>
			moveActionFn({ data: { brandId, actionId, status } }),
		onMutate: async ({ actionId, status }) => {
			await queryClient.cancelQueries({ queryKey: actionKeys.board(brandId) });
			const board = queryClient.getQueryData<Board>(actionKeys.board(brandId));
			patchAction(queryClient, brandId, actionId, (action) => movedTo(action, status));
			return { previous: board?.actions.find((action) => action.id === actionId) };
		},
		onError: (_error, { actionId }, context) => {
			const previous = context?.previous;
			if (previous) patchAction(queryClient, brandId, actionId, () => previous);
		},
		onSettled: () => {
			// A refetch between two quick moves would show the second one undone.
			if (queryClient.isMutating({ mutationKey: MOVE_KEY }) > 1) return;
			return queryClient.invalidateQueries({ queryKey: actionKeys.all(brandId) });
		},
	});
}

export function useDeleteAction() {
	const brandId = useResolvedBrandId() ?? "";
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (actionId: string) => deleteActionFn({ data: { brandId, actionId } }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: actionKeys.all(brandId) }),
	});
}
