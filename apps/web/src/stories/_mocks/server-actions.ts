/** Mock for @/server/actions: an empty board that accepts anything. */
import type { Board } from "@/server/actions-core";

export const getBoardFn = async (..._args: unknown[]): Promise<Board> => ({ actions: [], members: [] });
export const getActionKeysFn = async (..._args: unknown[]) => ({});
export const addFindingFn = async (..._args: unknown[]) => ({ id: "action-1", created: true });
export const createActionFn = async (..._args: unknown[]) => ({ id: "action-1" });
export const updateActionFn = async (..._args: unknown[]) => undefined;
export const moveActionFn = async (..._args: unknown[]) => undefined;
export const deleteActionFn = async (..._args: unknown[]) => undefined;
