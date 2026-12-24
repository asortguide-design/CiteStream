/** /sitemap.xml, the list of public pages for search engines. Submit its address once in Google Search Console. */
import { createFileRoute } from "@tanstack/react-router";
import { getDeployment } from "@workspace/deployment";
import { publicMenuFn } from "@/server/blog";

export const Route = createFileRoute("/sitemap.xml")({
	server: {
		handlers: {
			GET: async () => {
				const site = getDeployment().branding.url.replace(/\/$/, "");
				const { posts } = await publicMenuFn();
				const pages = posts.length > 0 ? [{ path: "/blog", changed: posts[0].date }] : [];
				for (const post of posts) pages.push({ path: `/blog/${post.slug}`, changed: post.updated ?? post.date });
				const urls = pages.map(
					({ path, changed }) => `<url><loc>${site}${encodeURI(path)}</loc><lastmod>${changed}</lastmod></url>`,
				);
				return new Response(
					`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`,
					{ headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=3600" } },
				);
			},
		},
	},
});
