/** /blog, every guide. The topic and the search words live in the address, so a filtered list can be shared. */
import { IconSearch } from "@tabler/icons-react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@workspace/ui/components/input-group";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useEffect, useState } from "react";
import { PostCard } from "@/components/blog/post-card";
import { TOPIC_TEXT } from "@/components/blog/topics";
import { Marked } from "@/components/kit";
import { PublicLayout } from "@/components/public/public-layout";
import { RichMessage } from "@/components/rich-message";
import { getSession } from "@/lib/auth/session";
import { BLOG_TOPICS, type BlogTopic, searchPosts } from "@/lib/blog";
import { publicMenuQuery } from "@/lib/public-menu";
import { buildTitle, getAppName } from "@/lib/route-head";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/blog/")({
	validateSearch: (search: Record<string, unknown>): { topic?: BlogTopic; q?: string } => ({
		topic: BLOG_TOPICS.find((topic) => topic === search.topic),
		// A search for "2026" arrives as a number.
		q: ["string", "number"].includes(typeof search.q) ? String(search.q).slice(0, 80) || undefined : undefined,
	}),
	beforeLoad: async () => ({ signedIn: Boolean(await getSession()) }),
	loader: async ({ context }) => {
		const { posts } = await context.queryClient.ensureQueryData(publicMenuQuery);
		if (posts.length === 0) throw notFound();
	},
	head: ({ match }) => {
		const title = buildTitle(m.blog(), { appName: getAppName(match) });
		const site = match.context.clientConfig?.branding.url.replace(/\/$/, "") ?? "";
		return {
			meta: [
				{ title },
				{ name: "description", content: m.blog_description() },
				{ property: "og:title", content: title },
				{ property: "og:description", content: m.blog_description() },
				{ property: "og:url", content: `${site}/blog` },
			],
			links: [{ rel: "canonical", href: `${site}/blog` }],
		};
	},
	component: BlogPage,
});

function BlogPage() {
	const { signedIn } = Route.useRouteContext();
	const { topic, q } = Route.useSearch();
	const navigate = Route.useNavigate();
	const { data } = useSuspenseQuery(publicMenuQuery);
	// The box keeps its own copy: the address updates a moment later, and fast typing would lose letters.
	const [text, setText] = useState(q ?? "");
	useEffect(() => {
		if (!q) setText("");
	}, [q]);
	const search = text.trim() || undefined;
	const posts = searchPosts(data.posts, { topic, q: search });
	// The big first card says "newest", which is only true of the unfiltered list.
	const featured = topic || search ? undefined : posts[0];
	const rest = featured ? posts.slice(1) : posts;

	return (
		<PublicLayout signedIn={signedIn}>
			<div className="mx-auto max-w-6xl px-5 pt-12 pb-20 sm:px-8 sm:pt-16">
				<h1 className="max-w-[20ch] text-4xl leading-[1.15] font-bold tracking-tight text-balance sm:text-5xl sm:leading-[1.12]">
					<RichMessage message={m.blog_title} tags={{ mark: (children) => <Marked>{children}</Marked> }} />
				</h1>
				<p className="mt-5 max-w-[54ch] text-lg text-pretty text-muted-foreground">{m.blog_intro()}</p>

				<div className="mt-9 flex flex-col-reverse gap-4 border-b pb-5 md:flex-row md:items-center md:justify-between">
					<nav aria-label={m.topics()} className="flex flex-wrap gap-2">
						<TopicLink q={q} current={!topic}>
							{m.all_topics()}
						</TopicLink>
						{BLOG_TOPICS.map((each) => (
							<TopicLink key={each} topic={each} q={q} current={topic === each}>
								{TOPIC_TEXT[each].name()}
							</TopicLink>
						))}
					</nav>
					<InputGroup className="md:max-w-64">
						<InputGroupAddon>
							<IconSearch />
						</InputGroupAddon>
						<InputGroupInput
							type="search"
							aria-label={m.search_guides()}
							placeholder={m.search_guides()}
							maxLength={80}
							value={text}
							onChange={(event) => {
								setText(event.target.value);
								navigate({
									search: { topic, q: event.target.value || undefined },
									replace: true,
									resetScroll: false,
								});
							}}
						/>
					</InputGroup>
				</div>

				{featured && (
					<div className="mt-10 border-b pb-12">
						<PostCard post={featured} featured />
					</div>
				)}
				{rest.length > 0 && (
					<div className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
						{rest.map((post) => (
							<PostCard key={post.slug} post={post} />
						))}
					</div>
				)}
				{posts.length === 0 && (
					<div role="status" className="py-16">
						<p className="text-xl font-semibold">{m.no_guides_found()}</p>
						<p className="mt-1.5 text-muted-foreground">{m.no_guides_found_body()}</p>
						<Link to="/blog" search={{}} className={cn(buttonVariants({ variant: "outline" }), "mt-5")}>
							{m.show_all_guides()}
						</Link>
					</div>
				)}
			</div>
		</PublicLayout>
	);
}

function TopicLink({
	topic,
	q,
	current,
	children,
}: {
	topic?: BlogTopic;
	q?: string;
	current: boolean;
	children: ReactNode;
}) {
	return (
		<Link
			to="/blog"
			search={{ topic, q }}
			resetScroll={false}
			aria-current={current ? "true" : undefined}
			className={cn(
				"rounded-md px-3 py-1.5 text-sm font-medium",
				current ? "bg-marker text-marker-foreground" : "bg-muted hover:bg-accent",
			)}
		>
			{children}
		</Link>
	);
}
