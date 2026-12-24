import type { TrafficProblem } from "@/lib/traffic";
import { m } from "@/paraglide/messages";

const MESSAGES: Record<TrafficProblem, (inputs: { email: string }) => string> = {
	key_revoked: () => m.ga_key_revoked(),
	no_access: ({ email }) => m.ga_no_access({ email }),
	bad_property: () => m.ga_bad_property(),
	api_disabled: () => m.ga_api_disabled(),
	quota: () => m.ga_quota(),
	unreachable: () => m.ga_unreachable(),
	too_large: () => m.ga_too_large(),
	key_unreadable: () => m.ga_key_unreadable(),
	unknown: () => m.ga_unknown_problem(),
};

/** What went wrong and what to do about it, in the reader's words. */
export function trafficProblemMessage(problem: TrafficProblem, accountEmail: string): string {
	return MESSAGES[problem]({ email: accountEmail });
}
