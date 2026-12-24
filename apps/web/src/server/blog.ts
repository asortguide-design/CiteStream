/** What the public menu bar and the blog need. No sign-in, and nothing here touches customer data. */
import { createServerFn } from "@tanstack/react-start";
import { getDeploymentModeFromEnv } from "@workspace/config/env";
import { publishedBoards } from "@workspace/lib/city-boards/store";
import { z } from "zod";
import type { PostSummary } from "@/lib/blog";
import { BLOG_POSTS } from "@/server/blog-posts";

/** A whitelabel copy runs under another company's name, so our articles don't belong on it. */
const posts = () => (getDeploymentModeFromEnv() === "whitelabel" ? [] : BLOG_POSTS);

async function hasPublishedBoards(): Promise<boolean> {
	try {
		return (await publishedBoards()).length > 0;
	} catch (error) {
		// The menu bar is on the sign-in page too, which has to open even if this table isn't there yet.
		console.error("[public-menu] could not look up city leaderboards", error);
		return false;
	}
}

export const publicMenuFn = createServerFn({ method: "GET" }).handler(async () => ({
	posts: posts().map(({ body: _body, ...summary }): PostSummary => summary),
	hasBoards: await hasPublishedBoards(),
}));

export const openPostFn = createServerFn({ method: "GET" })
	.validator(z.object({ slug: z.string().max(120) }))
	.handler(async ({ data }) => posts().find((post) => post.slug === data.slug) ?? null);
