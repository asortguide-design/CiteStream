import { createServerFn } from "@tanstack/react-start";
import { MAX_DOCUMENT_CHARS } from "@workspace/lib/library/limits";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/helpers";
import {
	addDocument,
	documentPoints,
	listDocuments,
	removeDocument,
	removePoint,
	rereadDocument,
} from "@/server/library-core";

const byId = z.object({ id: z.uuid() });

export const listDocumentsFn = createServerFn({ method: "GET" }).handler(async () => {
	await requireAdmin();
	return listDocuments();
});

export const documentPointsFn = createServerFn({ method: "GET" })
	.validator(byId)
	.handler(async ({ data }) => {
		await requireAdmin();
		return documentPoints(data.id);
	});

export const addDocumentFn = createServerFn({ method: "POST" })
	.validator(
		z.union([
			z.object({
				title: z.string().trim().min(1).max(300),
				text: z
					.string()
					.min(1)
					.max(MAX_DOCUMENT_CHARS)
					// Postgres can't store it.
					.transform((text) => text.replaceAll("\0", "")),
			}),
			z.object({ url: z.url({ protocol: /^https?$/ }).max(2000) }),
		]),
	)
	.handler(async ({ data }) => {
		await requireAdmin();
		await addDocument(data);
	});

export const rereadDocumentFn = createServerFn({ method: "POST" })
	.validator(byId)
	.handler(async ({ data }) => {
		await requireAdmin();
		await rereadDocument(data.id);
	});

export const removeDocumentFn = createServerFn({ method: "POST" })
	.validator(byId)
	.handler(async ({ data }) => {
		await requireAdmin();
		await removeDocument(data.id);
	});

export const removePointFn = createServerFn({ method: "POST" })
	.validator(byId)
	.handler(async ({ data }) => {
		await requireAdmin();
		await removePoint(data.id);
	});
