/** Mock for @/server/{changes,markets,next-steps,run-sources}. Types are erased, so the real modules never load. */
import type { ChangesResponse } from "@/server/changes";
import type { MarketsResponse } from "@/server/markets";
import type { NextSteps } from "@/server/next-steps";

export type { ChangesResponse } from "@/server/changes";
export type { MarketsResponse } from "@/server/markets";
export type { NextSteps } from "@/server/next-steps";
export type { RunSource } from "@/server/run-sources";

let _changes: ChangesResponse | null = null;
let _markets: MarketsResponse | null = null;
let _nextSteps: NextSteps = { source: "board", total: 0, items: [] };

export const setMockChanges = (changes: ChangesResponse) => {
	_changes = changes;
};
export const setMockMarkets = (markets: MarketsResponse) => {
	_markets = markets;
};
export const setMockNextSteps = (steps: NextSteps) => {
	_nextSteps = steps;
};

export const getChangesFn = async (..._args: unknown[]) => _changes;
export const getMarketsFn = async (..._args: unknown[]) => _markets;
export const getNextStepsFn = async (..._args: unknown[]) => _nextSteps;
export const getRunSourcesFn = async (..._args: unknown[]) => ({});
