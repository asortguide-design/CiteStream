/** Every blog file, read when the site is built. Adding a file to src/content/blog is all it takes to publish it. */
import { BLOG_TOPICS, type Post, parsePost } from "@/lib/blog";

const files = import.meta.glob<string>("../content/blog/*.md", { query: "?raw", import: "default", eager: true });

function readPosts(): Post[] {
	const posts: Post[] = [];
	for (const [path, file] of Object.entries(files)) {
		const slug = path.slice(path.lastIndexOf("/") + 1, -".md".length);
		try {
			posts.push(parsePost(slug, file));
		} catch (error) {
			// One mistyped file should hide itself, not take the menu bar and every other post down with it.
			console.error("[blog] skipped a post", error);
		}
	}
	return posts.sort(
		(a, b) =>
			b.date.localeCompare(a.date) ||
			BLOG_TOPICS.indexOf(a.topic) - BLOG_TOPICS.indexOf(b.topic) ||
			a.title.localeCompare(b.title),
	);
}

export const BLOG_POSTS = readPosts();
