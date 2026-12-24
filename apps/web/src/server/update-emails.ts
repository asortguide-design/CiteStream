/** The email choices page. The link's token stands in for signing in, so it can change these two choices and nothing else. */
import { createServerFn } from "@tanstack/react-start";
import { openPreferences, preferencesToken, savePreferences } from "@workspace/lib/updates/preferences";
import { z } from "zod";
import { requireAuthSession } from "@/lib/auth/helpers";

export const openEmailChoicesFn = createServerFn({ method: "GET" })
	.validator(z.object({ token: z.string().max(60) }))
	.handler(({ data }) => openPreferences(data.token));

export const saveEmailChoicesFn = createServerFn({ method: "POST" })
	.validator(z.object({ token: z.string().max(60), weekly: z.boolean(), rivalAlerts: z.boolean() }))
	.handler(async ({ data: { token, ...choices } }) => {
		if (!(await savePreferences(token, choices))) throw new Error("This link doesn't match anyone");
	});

export const myEmailTokenFn = createServerFn({ method: "GET" }).handler(async () => {
	const session = await requireAuthSession();
	return preferencesToken(session.user.id);
});
