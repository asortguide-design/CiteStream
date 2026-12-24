import { createServerFn } from "@tanstack/react-start";
import {
	addBoard,
	deleteBoard,
	hideBusiness,
	listBoards,
	openBoard,
	publishBoard,
	publishedBoards,
	runBoardAgain,
} from "@workspace/lib/city-boards/store";
import { z } from "zod";
import { getAuthSession, isAdmin, requireAdmin } from "@/lib/auth/helpers";

const byId = z.object({ id: z.uuid() });
/** Both go into the questions put to the AI, so they stay short and plain. */
const plainName = z
	.string()
	.trim()
	.min(2)
	.max(40)
	.regex(/^[\p{L}\p{M}\d][\p{L}\p{M}\d .,&'()/-]*$/u);

export const listBoardsFn = createServerFn({ method: "GET" }).handler(async () => {
	await requireAdmin();
	return listBoards();
});

export const addBoardFn = createServerFn({ method: "POST" })
	.validator(z.object({ city: plainName, category: plainName }))
	.handler(async ({ data }) => {
		await requireAdmin();
		return { added: await addBoard(data.city, data.category.toLowerCase()) };
	});

export const publishBoardFn = createServerFn({ method: "POST" })
	.validator(byId.extend({ published: z.boolean() }))
	.handler(async ({ data }) => {
		await requireAdmin();
		await publishBoard(data.id, data.published);
	});

export const hideBusinessFn = createServerFn({ method: "POST" })
	.validator(byId.extend({ name: z.string().max(300), hide: z.boolean() }))
	.handler(async ({ data }) => {
		await requireAdmin();
		await hideBusiness(data.id, data.name, data.hide);
	});

export const runBoardAgainFn = createServerFn({ method: "POST" })
	.validator(byId)
	.handler(async ({ data }) => {
		await requireAdmin();
		await runBoardAgain(data.id);
	});

export const deleteBoardFn = createServerFn({ method: "POST" })
	.validator(byId)
	.handler(async ({ data }) => {
		await requireAdmin();
		await deleteBoard(data.id);
	});

/** Open to anyone once published. Before that only an admin sees it, marked as a draft. */
export const openBoardFn = createServerFn({ method: "GET" })
	.validator(z.object({ slug: z.string().max(80) }))
	.handler(async ({ data }) => {
		const board = await openBoard(data.slug);
		if (board) return { board, draft: false };
		const session = await getAuthSession();
		if (!session || !isAdmin(session)) return null;
		const draft = await openBoard(data.slug, true);
		return draft && { board: draft, draft: true };
	});

export const publishedBoardsFn = createServerFn({ method: "GET" }).handler(async () =>
	(await publishedBoards()).map(({ slug, city, category, result }) => ({
		slug,
		city,
		category,
		businesses: result.businesses.length,
	})),
);
