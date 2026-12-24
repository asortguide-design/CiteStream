import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { MAX_PERSONA_QUESTIONS, MAX_WORDING, personaSchema } from "@/lib/personas";
import { recordActivity } from "@/server/activity";
import {
	addPersonaQuestions,
	createPersona,
	deletePersona,
	draftWordings,
	getPersonaAnswers,
	getPersonas,
	updatePersona,
} from "@/server/personas";

const input = z.object({ brandId: z.string() });
const onePersona = input.extend({ personaId: z.uuid() });

const distinct = <T>(items: T[], key: (item: T) => string) => new Set(items.map(key)).size === items.length;

const wordingsInput = z
	.array(z.object({ sourcePromptId: z.uuid(), value: z.string().trim().min(1).max(MAX_WORDING) }))
	.max(MAX_PERSONA_QUESTIONS)
	.refine((wordings) => distinct(wordings, (wording) => wording.sourcePromptId));

export const getPersonasFn = createServerFn({ method: "GET" })
	.validator(input.extend({ timezone: z.string().default("UTC") }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getPersonas(data.brandId, data.timezone);
	});

export const getPersonaAnswersFn = createServerFn({ method: "GET" })
	.validator(onePersona.extend({ sourcePromptId: z.uuid() }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getPersonaAnswers(data.brandId, data.personaId, data.sourcePromptId);
	});

export const draftWordingsFn = createServerFn({ method: "POST" })
	.validator(
		input.extend({
			persona: personaSchema,
			promptIds: z
				.array(z.uuid())
				.min(1)
				.max(MAX_PERSONA_QUESTIONS)
				.refine((ids) => distinct(ids, (id) => id)),
		}),
	)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return draftWordings(data.brandId, data.persona, data.promptIds);
	});

export const createPersonaFn = createServerFn({ method: "POST" })
	.validator(input.extend({ persona: personaSchema, wordings: wordingsInput }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const persona = await createPersona(data.brandId, data.persona, data.wordings);
		await recordActivity(session, { brandId: data.brandId, kind: "persona.created", subject: persona.name });
		return { id: persona.id };
	});

export const addPersonaQuestionsFn = createServerFn({ method: "POST" })
	.validator(onePersona.extend({ wordings: wordingsInput.min(1) }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const persona = await addPersonaQuestions(data.brandId, data.personaId, data.wordings);
		await recordActivity(session, { brandId: data.brandId, kind: "prompts.updated", subject: persona.name });
		return { id: persona.id };
	});

export const updatePersonaFn = createServerFn({ method: "POST" })
	.validator(onePersona.extend({ persona: personaSchema }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		await updatePersona(data.brandId, data.personaId, data.persona);
		return { id: data.personaId };
	});

export const deletePersonaFn = createServerFn({ method: "POST" })
	.validator(onePersona.extend({ prompts: z.enum(["keep", "pause", "delete"]) }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const persona = await deletePersona(data.brandId, data.personaId, data.prompts);
		await recordActivity(session, { brandId: data.brandId, kind: "persona.deleted", subject: persona.name });
		return { id: persona.id };
	});
