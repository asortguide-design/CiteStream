/**
 * Turns a blog file into a post. Each post is one Markdown file in src/content/blog; the file's name is
 * its address, and the lines between the two "---" at the top are its settings.
 */
import { z } from "zod";

export const BLOG_TOPICS = ["basics", "measure", "website", "industries"] as const;
export type BlogTopic = (typeof BLOG_TOPICS)[number];

export const POST_ICONS = ["clinic", "home", "store", "school", "food", "travel", "office"] as const;
export type PostIcon = (typeof POST_ICONS)[number];

const day = z.iso.date();

const settingsSchema = z.object({
	title: z.string().min(1),
	/** A shorter title for the menu bar. */
	menu: z.string().min(1).optional(),
	description: z.string().min(1),
	topic: z.enum(BLOG_TOPICS),
	/** The customer question drawn on the post's cover. */
	question: z.string().min(1).max(60),
	icon: z.enum(POST_ICONS).optional(),
	date: day,
	updated: day.optional(),
});

export type PostSummary = z.infer<typeof settingsSchema> & { slug: string; minutes: number };
export type Post = PostSummary & { body: string };

const WORDS_PER_MINUTE = 220;

function readSettings(block: string): Record<string, string> {
	const settings: Record<string, string> = {};
	for (const line of block.split("\n")) {
		// Only the first colon separates, so a title may contain one of its own.
		const colon = line.indexOf(":");
		if (colon === -1) continue;
		const value = line
			.slice(colon + 1)
			.trim()
			.replace(/^(["'])(.*)\1$/, "$2");
		if (value) settings[line.slice(0, colon).trim()] = value;
	}
	return settings;
}

/** Throws, naming the file, when the settings are missing or wrong. */
export function parsePost(slug: string, file: string): Post {
	// Windows editors end lines differently and may put an invisible mark at the start.
	const text = file.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
	const parts = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
	if (!parts) throw new Error(`${slug}.md must start with its settings between two "---" lines`);
	const settings = settingsSchema.safeParse(readSettings(parts[1]));
	if (!settings.success) throw new Error(`${slug}.md: ${z.prettifyError(settings.error)}`);
	const body = parts[2].trim();
	const minutes = Math.max(1, Math.round(body.split(/\s+/).length / WORDS_PER_MINUTE));
	return { ...settings.data, slug, minutes, body };
}

export function headingId(text: string): string {
	return text
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, "-")
		.replace(/^-|-$/g, "");
}

/** The post's "##" headings, for the "On This Page" list. */
export function postHeadings(body: string): { id: string; text: string }[] {
	const withoutCode = body.replace(/^```[\s\S]*?^```/gm, "");
	return [...withoutCode.matchAll(/^## (.+)$/gm)].map(([, heading]) => {
		const text = heading.replace(/[*_`]/g, "").trim();
		return { id: headingId(text), text };
	});
}

export function searchPosts(posts: PostSummary[], { topic, q }: { topic?: BlogTopic; q?: string }): PostSummary[] {
	const words = (q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
	return posts.filter((post) => {
		if (topic && post.topic !== topic) return false;
		const text = `${post.title} ${post.description} ${post.menu ?? ""} ${post.question}`.toLowerCase();
		return words.every((word) => text.includes(word));
	});
}

/** Same topic first, then the newest of the rest. */
export function relatedPosts(posts: PostSummary[], current: PostSummary, count = 3): PostSummary[] {
	const others = posts.filter((post) => post.slug !== current.slug);
	return [
		...others.filter((post) => post.topic === current.topic),
		...others.filter((post) => post.topic !== current.topic),
	].slice(0, count);
}
