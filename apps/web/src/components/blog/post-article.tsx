import { IconArrowUpRight } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { PostCard, postDate } from "@/components/blog/post-card";
import { PostCover } from "@/components/blog/post-cover";
import { TOPIC_TEXT } from "@/components/blog/topics";
import { useAppName } from "@/hooks/use-app-name";
import { headingId, type Post, type PostSummary, postHeadings } from "@/lib/blog";
import { m } from "@/paraglide/messages";

/** Each opens the assistant with the request already typed; the reader still has to send it. */
const ASSISTANTS = [
	{ name: "ChatGPT", address: "https://chatgpt.com/?q=" },
	{ name: "Claude", address: "https://claude.ai/new?q=" },
	{ name: "Perplexity", address: "https://www.perplexity.ai/search?q=" },
];

const plainText = (node: ReactNode): string => {
	if (typeof node === "string" || typeof node === "number") return String(node);
	if (Array.isArray(node)) return node.map(plainText).join("");
	return node && typeof node === "object" && "props" in node
		? plainText((node.props as { children?: ReactNode }).children)
		: "";
};

const components: Components = {
	h2: ({ children }) => <h2 id={headingId(plainText(children))}>{children}</h2>,
	a: ({ href = "", children }) =>
		href.startsWith("/") ? (
			<Link to={href}>{children}</Link>
		) : (
			<a href={href} target="_blank" rel="noopener noreferrer">
				{children}
			</a>
		),
	table: ({ children }) => (
		<div className="overflow-x-auto">
			<table className="min-w-[34rem]">{children}</table>
		</div>
	),
};

export function PostArticle({
	post,
	url,
	related,
	hasCheck,
}: {
	post: Post;
	url: string;
	related: PostSummary[];
	hasCheck: boolean;
}) {
	const appName = useAppName();
	const headings = useMemo(() => postHeadings(post.body), [post.body]);
	const ask = encodeURIComponent(m.summarize_prompt({ url }));

	return (
		<>
			<article className="mx-auto max-w-6xl px-5 pt-8 pb-16 sm:px-8 sm:pt-10">
				<header className="grid items-center gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
					<div>
						<p className="text-sm text-muted-foreground">
							<Link to="/blog" search={{}} className="underline-offset-4 hover:underline">
								{m.blog()}
							</Link>
							{" / "}
							<Link to="/blog" search={{ topic: post.topic }} className="underline-offset-4 hover:underline">
								{TOPIC_TEXT[post.topic].name()}
							</Link>
						</p>
						<h1 className="mt-4 text-3xl leading-[1.15] font-bold tracking-tight text-balance sm:text-[2.75rem]">
							{post.title}
						</h1>
						<p className="mt-4 max-w-[52ch] text-lg text-pretty text-muted-foreground">{post.description}</p>
						<p className="mt-5 text-sm text-muted-foreground">
							{m.written_by_team({ name: appName })} · <time dateTime={post.date}>{postDate(post.date)}</time> ·{" "}
							{m.minutes_to_read({ minutes: post.minutes })}
							{post.updated && <> · {m.post_updated({ date: postDate(post.updated) })}</>}
						</p>
					</div>
					<PostCover post={post} />
				</header>

				<div className="mt-10 grid gap-x-14 gap-y-8 border-t pt-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
					<aside className="lg:order-last">
						<div className="lg:sticky lg:top-24 lg:max-h-[calc(100svh-7rem)] lg:overflow-y-auto">
							<OnThisPage headings={headings} />
							<div className="mt-6 hidden lg:block">
								<Summarize ask={ask} />
								{hasCheck && (
									<div className="mt-7 rounded-lg bg-rail p-5 text-rail-foreground">
										<p className="font-bold tracking-tight text-balance">{m.promo_guides_title()}</p>
										<p className="mt-1.5 text-sm text-pretty text-rail-muted">{m.promo_body()}</p>
										<CheckLink className="mt-4" />
									</div>
								)}
							</div>
						</div>
					</aside>
					<div className="min-w-0">
						<div className="prose max-w-[42.5rem] text-[1.0625rem] leading-[1.75] text-foreground prose-headings:scroll-mt-24 prose-headings:tracking-tight prose-headings:text-foreground prose-h2:mt-12 prose-h2:text-2xl prose-strong:text-foreground prose-a:font-medium prose-a:text-primary prose-a:underline-offset-4 prose-blockquote:border-marker prose-blockquote:font-normal prose-blockquote:not-italic prose-blockquote:text-foreground prose-code:font-medium prose-code:text-foreground prose-code:before:content-none prose-code:after:content-none prose-pre:bg-rail prose-pre:text-rail-foreground prose-table:text-[0.9375rem] prose-table:leading-snug prose-th:text-foreground [&_blockquote_p]:before:content-none [&_blockquote_p]:after:content-none [&_pre_code]:font-normal [&_pre_code]:text-inherit">
							<ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
								{post.body.replaceAll("{{app}}", appName)}
							</ReactMarkdown>
						</div>
						<div className="mt-10 border-t pt-6 lg:hidden">
							<Summarize ask={ask} />
						</div>
					</div>
				</div>
			</article>

			{hasCheck && (
				<section className="bg-rail text-rail-foreground">
					<div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-12 gap-y-6 px-5 py-12 sm:px-8">
						<div>
							<h2 className="text-2xl font-bold tracking-tight text-balance sm:text-3xl">{m.promo_guides_title()}</h2>
							<p className="mt-2 text-rail-muted">{m.promo_body()}</p>
						</div>
						<CheckLink />
					</div>
				</section>
			)}

			{related.length > 0 && (
				<section className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
					<h2 className="text-2xl font-bold tracking-tight">{m.keep_reading()}</h2>
					<div className="mt-7 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
						{related.map((each) => (
							<PostCard key={each.slug} post={each} />
						))}
					</div>
				</section>
			)}
		</>
	);
}

function CheckLink({ className }: { className?: string }) {
	return (
		<Link
			to="/check"
			search={{ ref: "blog" }}
			className={cn(buttonVariants(), "bg-marker text-marker-foreground hover:bg-marker/90", className)}
		>
			{m.free_ai_check()}
		</Link>
	);
}

function Summarize({ ask }: { ask: string }) {
	return (
		<div>
			<h2 className="text-sm font-semibold">{m.summarize_with()}</h2>
			<ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
				{ASSISTANTS.map(({ name, address }) => (
					<li key={name}>
						<a
							href={`${address}${ask}`}
							target="_blank"
							rel="noopener noreferrer"
							aria-label={m.summarize_with_assistant({ assistant: name })}
							className="inline-flex items-center gap-0.5 text-primary underline-offset-4 hover:underline"
						>
							{name}
							<IconArrowUpRight className="size-3.5" aria-hidden="true" />
						</a>
					</li>
				))}
			</ul>
		</div>
	);
}

/** The heading the reader has most recently scrolled past. */
function useCurrentHeading(headings: { id: string }[]) {
	const [current, setCurrent] = useState<string>();
	useEffect(() => {
		const update = () => {
			const passed = headings.filter(({ id }) => {
				const top = document.getElementById(id)?.getBoundingClientRect().top;
				return top !== undefined && top < 140;
			});
			setCurrent(passed.at(-1)?.id);
		};
		update();
		window.addEventListener("scroll", update, { passive: true });
		return () => window.removeEventListener("scroll", update);
	}, [headings]);
	return current;
}

function OnThisPage({ headings }: { headings: { id: string; text: string }[] }) {
	const current = useCurrentHeading(headings);
	if (headings.length < 2) return null;
	const list = (
		<ul className="mt-2 border-l text-sm">
			{headings.map(({ id, text }) => (
				<li key={id}>
					<a
						href={`#${id}`}
						aria-current={current === id ? "location" : undefined}
						className={cn(
							"-ml-px block border-l-4 py-1.5 pl-3 text-pretty hover:text-foreground",
							current === id ? "border-marker font-medium" : "border-transparent text-muted-foreground",
						)}
					>
						{text}
					</a>
				</li>
			))}
		</ul>
	);
	return (
		<>
			<nav aria-label={m.on_this_page()} className="hidden lg:block">
				<h2 className="text-sm font-semibold">{m.on_this_page()}</h2>
				{list}
			</nav>
			<details className="rounded-lg border px-4 py-3 lg:hidden">
				<summary className="cursor-pointer text-sm font-semibold">{m.on_this_page()}</summary>
				{list}
			</details>
		</>
	);
}
