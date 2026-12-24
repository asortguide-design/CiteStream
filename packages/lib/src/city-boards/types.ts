/** What a finished city board holds, and how names are counted. Safe to use in the browser. */
import { z } from "zod";
import { tally } from "../brand-check/types";

export const boardResultSchema = z.object({
	version: z.literal(1),
	model: z.string(),
	/** How many answers were read. */
	answers: z.number().int().positive(),
	/** Most named first. */
	businesses: z.array(z.object({ name: z.string(), count: z.number().int().positive() })),
	sources: z.array(z.object({ name: z.string(), count: z.number().int().positive() })),
});

export type BoardResult = z.infer<typeof boardResultSchema>;

export interface NameGroup {
	name: string;
	spellings: string[];
}

const MOST_LISTED = 20;
/** Named once in twenty answers is as likely chance as anything. */
const MIN_COUNT = 2;

/** Counts answers, not mentions: one that says a name three times, or spells it two ways, still counts once. */
export function countBusinesses(named: string[][], groups: NameGroup[]): BoardResult["businesses"] {
	const seen = new Set(named.flat().map((name) => name.toLowerCase()));
	const canonical = new Map<string, string>();
	for (const { name, spellings } of groups) {
		// The groups come from a model, so a heading none of the answers used is dropped.
		if (!seen.has(name.toLowerCase())) continue;
		for (const spelling of spellings) canonical.set(spelling.toLowerCase(), name);
	}
	const merged = named.map((list) => list.map((name) => canonical.get(name.toLowerCase()) ?? name));
	return tally(merged, MOST_LISTED).filter(({ count }) => count >= MIN_COUNT);
}
