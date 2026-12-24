/** Storybook stand-in for the server functions behind Site Health, Fact Check, Personas, Knowledge Base and rivals. */
import type { FactCheckOutcome, FactCheckState } from "@/server/fact-check";
import type { PersonasState } from "@/server/personas";
import type { RivalsState } from "@/server/rivals";
import type { SiteAuditEntry } from "@/server/site-health";

type Input = { data: Record<string, unknown> };

interface Fact {
	id: string;
	topic: string;
	statement: string;
	sourceUrl: string | null;
}

const EMPTY = {
	facts: [] as Fact[],
	audits: [] as SiteAuditEntry[],
	check: { facts: 0, checked: 0, remaining: 0, lastCheckedAt: null, findings: [] } as FactCheckState,
	personas: { personas: [], choices: [] } as PersonasState,
	rivals: { answers: 0, brand: { name: "", visibility: null }, visibility: {}, discovered: [] } as RivalsState,
	/** What the next write fails with. */
	writeError: null as string | null,
};

let state = EMPTY;
export const calls: { name: string; data: Record<string, unknown> }[] = [];

export function setMockTrust(next: Partial<typeof EMPTY> = {}) {
	state = { ...EMPTY, ...next };
	calls.length = 0;
}

const write =
	<T>(name: string, result: T) =>
	async ({ data }: Input): Promise<T> => {
		calls.push({ name, data });
		if (state.writeError) throw new Error(state.writeError);
		return result;
	};

export const getFactsFn = async (_: Input) => state.facts;
export const addFactsFn = write("addFacts", { added: 1 });
export const updateFactFn = write("updateFact", { id: "fact" });
export const deleteFactFn = write("deleteFact", { id: "fact" });

export const getFactCheckFn = async (_: Input) => state.check;
export const checkAnswersFn = write<FactCheckOutcome>("checkAnswers", { checked: 40, found: 2, failed: 0 });
export const reviewFindingsFn = write("reviewFindings", { status: "confirmed" });

export const getSiteAuditsFn = async (_: Input) => state.audits;
export const checkSiteFn = write("checkSite", { id: "audit", url: "https://acme.example" });

export const getPersonasFn = async (_: Input) => state.personas;
export const getPersonaAnswersFn = async (_: Input) => [];
export const draftWordingsFn = async ({ data }: Input) => {
	calls.push({ name: "draftWordings", data });
	return state.personas.choices
		.filter((choice) => (data.promptIds as string[]).includes(choice.id))
		.map((choice) => ({
			sourcePromptId: choice.id,
			question: choice.value,
			text: `I'm on a tight budget. ${choice.value}`,
			written: true,
		}));
};
export const createPersonaFn = write("createPersona", { id: "persona" });
export const addPersonaQuestionsFn = write("addPersonaQuestions", { id: "persona" });
export const updatePersonaFn = write("updatePersona", { id: "persona" });
export const deletePersonaFn = write("deletePersona", { id: "persona" });

export const getRivalsFn = async (_: Input) => state.rivals;
