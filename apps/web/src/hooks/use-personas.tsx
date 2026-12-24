import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBrandId } from "@/hooks/use-brand-id";
import { useInvalidatePromptsSummary } from "@/hooks/use-prompts-summary";
import { promptCost } from "@/lib/market-support";
import type { PersonaDraft } from "@/lib/personas";
import { browserTimezone } from "@/lib/viewer-timezone";
import { getMarketSupportFn } from "@/server/market-support";
import type { NewWording, PromptFate } from "@/server/personas";
import {
	addPersonaQuestionsFn,
	createPersonaFn,
	deletePersonaFn,
	draftWordingsFn,
	getPersonaAnswersFn,
	getPersonasFn,
	updatePersonaFn,
} from "@/server/personas-fn";

const personaKeys = {
	all: (brandId: string) => ["personas", brandId] as const,
	list: (brandId: string) => [...personaKeys.all(brandId), "list"] as const,
	answers: (brandId: string, personaId: string, sourcePromptId: string) =>
		[...personaKeys.all(brandId), "answers", personaId, sourcePromptId] as const,
};

export function usePersonas() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: personaKeys.list(brandId),
		queryFn: () => getPersonasFn({ data: { brandId, timezone: browserTimezone() } }),
		staleTime: 30_000,
	});
}

export function usePersonaAnswers(personaId: string, sourcePromptId: string) {
	const brandId = useBrandId();
	return useQuery({
		queryKey: personaKeys.answers(brandId, personaId, sourcePromptId),
		queryFn: () => getPersonaAnswersFn({ data: { brandId, personaId, sourcePromptId } }),
		staleTime: 60_000,
	});
}

/** What tracking one more question adds: answers a day, and the plan's allowance when it has one. */
export function useQuestionCost() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: ["market-support", brandId],
		queryFn: () => getMarketSupportFn({ data: { brandId } }),
		select: (support) => ({ perDay: promptCost(support).callsPerDay, allowance: support.promptAllowance ?? null }),
		staleTime: 5 * 60_000,
	});
}

export function useDraftWordings() {
	const brandId = useBrandId();
	return useMutation({
		mutationFn: (input: { persona: PersonaDraft; promptIds: string[] }) =>
			draftWordingsFn({ data: { brandId, ...input } }),
	});
}

export type PersonaChange =
	| { type: "create"; persona: PersonaDraft; wordings: NewWording[] }
	| { type: "edit"; personaId: string; persona: PersonaDraft }
	| { type: "add-questions"; personaId: string; wordings: NewWording[] }
	| { type: "delete"; personaId: string; prompts: PromptFate };

export function useChangePersonas() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	const invalidatePromptsSummary = useInvalidatePromptsSummary();
	return useMutation({
		mutationFn: async (change: PersonaChange): Promise<{ id: string }> => {
			switch (change.type) {
				case "create":
					return createPersonaFn({ data: { brandId, persona: change.persona, wordings: change.wordings } });
				case "edit":
					return updatePersonaFn({ data: { brandId, personaId: change.personaId, persona: change.persona } });
				case "add-questions":
					return addPersonaQuestionsFn({
						data: { brandId, personaId: change.personaId, wordings: change.wordings },
					});
				case "delete":
					return deletePersonaFn({ data: { brandId, personaId: change.personaId, prompts: change.prompts } });
			}
		},
		onSuccess: () => {
			invalidatePromptsSummary(brandId);
			return queryClient.invalidateQueries({ queryKey: personaKeys.all(brandId) });
		},
	});
}
