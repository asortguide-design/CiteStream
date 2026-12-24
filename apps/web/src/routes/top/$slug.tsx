/** /top/<slug>, which businesses AI names most in one city. Counts, in order, and never called a ranking of quality. */
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { getModelMeta } from "@workspace/config/models";
import { buttonVariants } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { CheckLayout } from "@/components/check/check-layout";
import { CheckNotice } from "@/components/check/check-notice";
import { Counted, ShareResult } from "@/components/check/check-result";
import { Meter } from "@/components/kit";
import { useLooseRouteContext } from "@/hooks/use-route-context";
import { boardHeadline } from "@/lib/city-boards";
import { getAppName } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import { openBoardFn } from "@/server/city-boards";

export const Route = createFileRoute("/top/$slug")({
	loader: async ({ params }) => {
		const opened = await openBoardFn({ data: { slug: params.slug } });
		if (!opened) throw notFound();
		return opened;
	},
	head: ({ match, loaderData }) => {
		if (!loaderData) return { meta: [{ title: m.board_not_found() }, { name: "robots", content: "noindex" }] };
		const { board, draft } = loaderData;
		const title = boardHeadline(board);
		const description = `${introOf(board)} ${m.board_not_quality()}`;
		const site = match.context.clientConfig?.branding.url.replace(/\/$/, "") ?? "";
		const image = `${site}/api/og/top/${board.slug}`;
		return {
			meta: [
				{ title: `${title} · ${getAppName(match)}` },
				...(draft ? [{ name: "robots", content: "noindex" }] : []),
				{ name: "description", content: description },
				{ property: "og:title", content: title },
				{ property: "og:description", content: description },
				{ property: "og:url", content: `${site}/top/${board.slug}` },
				{ property: "og:image", content: image },
				{ name: "twitter:title", content: title },
				{ name: "twitter:description", content: description },
				{ name: "twitter:image", content: image },
			],
		};
	},
	component: BoardPage,
	notFoundComponent: () => (
		<CheckLayout>
			<div className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
				<CheckNotice title={m.board_not_found()} body={m.board_not_found_body()} />
			</div>
		</CheckLayout>
	),
});

type Board = NonNullable<Awaited<ReturnType<typeof openBoardFn>>>["board"];

const introOf = ({ city, category, result }: Board) =>
	m.board_intro({ assistant: getModelMeta(result.model).label, category, city, answers: result.answers });

function BoardPage() {
	const { board, draft } = Route.useLoaderData();
	const checkOpen = useLooseRouteContext().clientConfig?.brandCheck;
	const { result, questions, ranAt, slug } = board;
	const headline = boardHeadline(board);
	// UTC on the server and in the browser alike, so both write the same day.
	const date = new Date(ranAt).toLocaleDateString(getLocale(), { dateStyle: "long", timeZone: "UTC" });

	return (
		<CheckLayout>
			<div className="mx-auto max-w-3xl space-y-12 px-5 py-12 sm:px-8 sm:py-16">
				{draft && <p className="rounded-md bg-muted px-4 py-3 text-sm">{m.board_draft()}</p>}
				<header>
					<h1 className="text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">{headline}</h1>
					<p className="mt-4 max-w-[62ch] text-pretty text-muted-foreground">{introOf(board)}</p>
					{result.businesses.length === 0 ? (
						<p className="mt-7 border-y py-6">{m.board_empty()}</p>
					) : (
						<ol className="mt-7 divide-y border-y">
							{result.businesses.map(({ name, count }) => (
								<li
									key={name}
									className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 py-3.5 sm:grid-cols-[minmax(0,1fr)_12rem_5rem]"
								>
									<span className="min-w-0 font-semibold break-words">{name}</span>
									<Meter
										value={count / result.answers}
										marked
										className="order-last col-span-2 h-2.5 sm:order-none sm:col-span-1"
									/>
									<span className="text-right text-sm text-muted-foreground tabular-nums">
										{m.board_count({ count, total: result.answers })}
									</span>
								</li>
							))}
						</ol>
					)}
					<p className="mt-3 max-w-[62ch] text-sm text-pretty text-muted-foreground">
						{m.board_not_quality()} {m.board_updated({ date })}.
					</p>
				</header>

				{checkOpen && (
					<section className="rounded-lg bg-rail p-6 text-rail-foreground sm:p-8">
						<h2 className="text-2xl font-bold tracking-tight">{m.board_cta()}</h2>
						<p className="mt-2 max-w-[60ch] text-pretty text-rail-muted">
							{m.board_cta_body({ assistant: getModelMeta(result.model).label })}
						</p>
						<Link
							to="/check"
							search={{ ref: "leaderboard" }}
							className={cn(buttonVariants({ size: "lg" }), "mt-6 bg-marker text-marker-foreground hover:bg-marker/90")}
						>
							{m.check_your_brand_free()}
						</Link>
					</section>
				)}

				{!draft && <ShareResult path={`/top/${slug}`} picture={`/api/og/top/${slug}`} headline={headline} />}

				<div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
					<section>
						<h2 className="text-lg font-semibold">{m.board_questions()}</h2>
						<p className="text-sm text-muted-foreground">{m.board_questions_detail()}</p>
						<ul className="mt-3 divide-y border-y text-sm">
							{questions.map((question) => (
								<li key={question} className="py-2 text-pretty">
									{question}
								</li>
							))}
						</ul>
					</section>
					<Counted
						title={m.check_sources_title()}
						note={m.check_sources_body()}
						rows={result.sources}
						none={m.check_sources_none()}
					/>
				</div>

				<Link to="/top" className="inline-block font-medium underline underline-offset-4">
					{m.boards_all()}
				</Link>
			</div>
		</CheckLayout>
	);
}
