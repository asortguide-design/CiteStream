import { Link } from "@tanstack/react-router";
import { cn } from "@workspace/ui/lib/utils";
import { PostCover } from "@/components/blog/post-cover";
import { TOPIC_TEXT } from "@/components/blog/topics";
import type { PostSummary } from "@/lib/blog";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

export const postDate = (date: string) =>
	new Date(date).toLocaleDateString(getLocale(), { dateStyle: "medium", timeZone: "UTC" });

/** The whole card is one link: the title's link is stretched over it. */
export function PostCard({ post, featured = false }: { post: PostSummary; featured?: boolean }) {
	return (
		<article
			className={cn(
				"group relative flex flex-col gap-4",
				featured && "gap-x-12 gap-y-6 md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-center",
			)}
		>
			<PostCover post={post} />
			<div>
				<p className="text-sm text-muted-foreground">
					{featured ? `${m.newest_guide()} · ${TOPIC_TEXT[post.topic].name()}` : TOPIC_TEXT[post.topic].name()}
				</p>
				<h2
					className={cn(
						"mt-1.5 font-bold tracking-tight text-balance",
						featured ? "text-2xl leading-tight sm:text-3xl" : "text-lg leading-snug",
					)}
				>
					<Link
						to="/blog/$slug"
						params={{ slug: post.slug }}
						className="decoration-marker decoration-4 underline-offset-4 outline-none group-hover:underline after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
					>
						{post.title}
					</Link>
				</h2>
				<p className={cn("mt-2 text-pretty text-muted-foreground", !featured && "text-[0.9375rem]")}>
					{post.description}
				</p>
				<p className="mt-3 text-sm text-muted-foreground">
					<time dateTime={post.date}>{postDate(post.date)}</time> · {m.minutes_to_read({ minutes: post.minutes })}
				</p>
			</div>
		</article>
	);
}
