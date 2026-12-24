/** Cleans what a stranger typed into the public form before anything is spent on it. */
import { cleanAndValidateDomain } from "../onboarding/utils";

export interface CheckInput {
	/** Host only, e.g. "kalosa.in". */
	website: string;
	city: string | null;
	rival: string | null;
}

export type CheckInputProblem = "website" | "city" | "rival" | "rival_is_you";

/** Names that only work inside a private network, or are reserved for examples. */
const NOT_PUBLIC = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa|test|example|invalid|onion)$/;
const MAX_NAME_CHARS = 50;
const MAX_NAME_WORDS = 5;

/**
 * A city or a company name, and nothing else. These words end up inside the question we ask AI
 * and on a card that carries our name, so sentences, links and symbols are turned away.
 */
function plainName(value: string): string | null {
	const name = value.trim().replace(/\s+/g, " ");
	const fine = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .&'’+-]*$/u.test(name);
	return fine && name.length <= MAX_NAME_CHARS && name.split(" ").length <= MAX_NAME_WORDS ? name : null;
}

export function parseCheckInput(raw: {
	website: string;
	city?: string;
	rival?: string;
}): { ok: true; input: CheckInput } | { ok: false; problem: CheckInputProblem } {
	const website = cleanAndValidateDomain(raw.website);
	const suffix = website?.split(".").at(-1) ?? "";
	if (!website || website.length > 253 || !/[a-z]/.test(suffix) || NOT_PUBLIC.test(website)) {
		return { ok: false, problem: "website" };
	}
	const city = raw.city?.trim() ? plainName(raw.city) : null;
	if (raw.city?.trim() && !city) return { ok: false, problem: "city" };
	// People paste a rival's web address as often as its name; both work.
	const rival = raw.rival?.trim() ? (cleanAndValidateDomain(raw.rival) ?? plainName(raw.rival)) : null;
	if (raw.rival?.trim() && !rival) return { ok: false, problem: "rival" };
	if (rival?.toLowerCase() === website) return { ok: false, problem: "rival_is_you" };
	return { ok: true, input: { website, city, rival } };
}

/** Two visitors who type the same thing get the same check, so we pay for it once. */
export function checkKey({ website, city, rival }: CheckInput): string {
	return [website, city ?? "", rival ?? ""].map((part) => part.toLowerCase()).join("|");
}
