import { describe, expect, it } from "vitest";
import { type PostSummary, parsePost, postHeadings, relatedPosts, searchPosts } from "@/lib/blog";

const files = import.meta.glob<string>("../../content/blog/*.md", { query: "?raw", import: "default", eager: true });
const slugOf = (path: string) => path.slice(path.lastIndexOf("/") + 1, -3);

const file = (settings = "") => `---
title: "Clinics: A Start"
description: What to do first.
topic: industries
question: Good clinic near me?
date: 2026-01-05
${settings}
---

Hello there.

## Pick **One** Thing

\`\`\`
## not a heading
\`\`\`
`;

describe("parsePost", () => {
	it("reads the settings, including a title with a colon", () => {
		expect(parsePost("clinics", file("updated: 2026-02-01"))).toMatchObject({
			slug: "clinics",
			title: "Clinics: A Start",
			topic: "industries",
			updated: "2026-02-01",
			minutes: 1,
		});
	});

	it("reads a file saved on Windows", () => {
		expect(parsePost("clinics", `\uFEFF${file().replace(/\n/g, "\r\n")}`).title).toBe("Clinics: A Start");
	});

	it("names the file when a setting is wrong or the settings are missing", () => {
		expect(() => parsePost("clinics", file().replace("industries", "recipes"))).toThrow(/clinics\.md.*/s);
		expect(() => parsePost("clinics", file().replace("2026-01-05", "5 Jan"))).toThrow(/clinics\.md/);
		expect(() => parsePost("clinics", "Hello")).toThrow(/clinics\.md/);
	});
});

it("lists headings without their formatting, and ignores code", () => {
	expect(postHeadings(parsePost("clinics", file()).body)).toEqual([{ id: "pick-one-thing", text: "Pick One Thing" }]);
});

describe("finding posts", () => {
	const post = (slug: string, topic: PostSummary["topic"], title: string): PostSummary => ({
		...parsePost(slug, file()),
		topic,
		title,
	});
	const posts = [post("a", "basics", "Alpha"), post("b", "measure", "Beta Count"), post("c", "measure", "Count Again")];

	it("needs every word to match, within the topic", () => {
		expect(searchPosts(posts, { q: "count beta" }).map((each) => each.slug)).toEqual(["b"]);
		expect(searchPosts(posts, { topic: "measure" }).map((each) => each.slug)).toEqual(["b", "c"]);
		expect(searchPosts(posts, { topic: "basics", q: "count" })).toEqual([]);
	});

	it("puts the same topic first in related posts and leaves out the current one", () => {
		expect(relatedPosts(posts, posts[2]).map((each) => each.slug)).toEqual(["b", "a"]);
	});
});

describe("published posts", () => {
	const posts = Object.entries(files).map(([path, text]) => parsePost(slugOf(path), text));

	it.each(posts.map((post) => [post.slug, post] as const))("%s links only to posts that exist", (_slug, post) => {
		const linked = [...post.body.matchAll(/\]\(\/blog\/([^)#]+)/g)].map(([, slug]) => slug);
		expect(posts.map((each) => each.slug)).toEqual(expect.arrayContaining(linked));
	});

	it.each(posts.map((post) => [post.slug, post] as const))("%s has headings that can be told apart", (_slug, post) => {
		const ids = postHeadings(post.body).map((heading) => heading.id);
		expect(new Set(ids).size).toBe(ids.length);
	});
});
