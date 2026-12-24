/** /blog/<file name>, one guide. */
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import { PostArticle } from "@/components/blog/post-article";
import { PublicLayout } from "@/components/public/public-layout";
import { getSession } from "@/lib/auth/session";
import { relatedPosts } from "@/lib/blog";
import { publicMenuQuery } from "@/lib/public-menu";
import { buildTitle, getAppName } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { openPostFn } from "@/server/blog";

export const Route = createFileRoute("/blog/$slug")({
	beforeLoad: async () => ({ signedIn: Boolean(await getSession()) }),
	loader: async ({ context, params }) => {
		const [post] = await Promise.all([
			openPostFn({ data: { slug: params.slug } }),
			context.queryClient.ensureQueryData(publicMenuQuery),
		]);
		if (!post) throw notFound();
		return post;
	},
	head: ({ match, loaderData: post }) => {
		const appName = getAppName(match);
		if (!post) return { meta: [{ title: buildTitle(m.post_not_found(), { appName }) }] };
		const site = match.context.clientConfig?.branding.url.replace(/\/$/, "") ?? "";
		const url = `${site}/blog/${post.slug}`;
		const image = `${site}/api/og?${new URLSearchParams({ title: post.title, description: post.description })}`;
		const publisher = { "@type": "Organization", name: appName, url: site };
		// The same facts in the form search engines read.
		const article = {
			"@context": "https://schema.org",
			"@type": "BlogPosting",
			headline: post.title,
			description: post.description,
			datePublished: post.date,
			dateModified: post.updated ?? post.date,
			mainEntityOfPage: url,
			image,
			author: publisher,
			publisher,
		};
		return {
			meta: [
				{ title: buildTitle(post.title, { appName }) },
				{ name: "description", content: post.description },
				{ property: "og:type", content: "article" },
				{ property: "og:title", content: post.title },
				{ property: "og:description", content: post.description },
				{ property: "og:url", content: url },
				{ property: "og:image", content: image },
				{ name: "twitter:title", content: post.title },
				{ name: "twitter:description", content: post.description },
				{ name: "twitter:image", content: image },
			],
			links: [{ rel: "canonical", href: url }],
			// "<" is escaped so no text in a post can close the script tag early.
			scripts: [{ type: "application/ld+json", children: JSON.stringify(article).replace(/</g, "\\u003c") }],
		};
	},
	component: PostPage,
	notFoundComponent: PostNotFound,
});

function PostPage() {
	const post = Route.useLoaderData();
	const { signedIn, clientConfig } = Route.useRouteContext();
	const { data } = useSuspenseQuery(publicMenuQuery);
	const site = clientConfig?.branding.url.replace(/\/$/, "") ?? "";
	return (
		<PublicLayout signedIn={signedIn}>
			<PostArticle
				post={post}
				url={`${site}/blog/${post.slug}`}
				related={relatedPosts(data.posts, post)}
				hasCheck={clientConfig?.brandCheck ?? false}
			/>
		</PublicLayout>
	);
}

function PostNotFound() {
	return (
		<PublicLayout>
			<div className="mx-auto max-w-3xl px-5 py-20 sm:px-8">
				<h1 className="text-3xl font-bold tracking-tight">{m.post_not_found()}</h1>
				<p className="mt-3 text-lg text-muted-foreground">{m.post_not_found_body()}</p>
				<Link to="/blog" search={{}} className={buttonVariants({ className: "mt-7" })}>
					{m.show_all_guides()}
				</Link>
			</div>
		</PublicLayout>
	);
}
