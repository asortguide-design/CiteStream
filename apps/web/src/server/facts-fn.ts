import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { factSchema, MAX_FACTS } from "@/lib/facts";
import { recordActivity } from "@/server/activity";
import { addFacts, deleteFact, listFacts, updateFact } from "@/server/facts";
import { nameList } from "@/server/name-list";

export const getFactsFn = createServerFn({ method: "GET" })
	.validator(z.object({ brandId: z.string() }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return listFacts(data.brandId);
	});

export const addFactsFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string(), facts: z.array(factSchema).min(1).max(MAX_FACTS) }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const added = await addFacts(data.brandId, data.facts);
		const subject = nameList(added.map((fact) => fact.topic));
		await recordActivity(session, { brandId: data.brandId, kind: "fact.created", subject });
		return { added: added.length };
	});

export const updateFactFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string(), factId: z.uuid(), fact: factSchema }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const fact = await updateFact(data.brandId, data.factId, data.fact);
		await recordActivity(session, { brandId: data.brandId, kind: "fact.updated", subject: fact.topic });
		return { id: fact.id };
	});

export const deleteFactFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string(), factId: z.uuid() }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const fact = await deleteFact(data.brandId, data.factId);
		await recordActivity(session, { brandId: data.brandId, kind: "fact.deleted", subject: fact.topic });
		return { id: fact.id };
	});
