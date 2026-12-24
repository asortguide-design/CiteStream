/** /top, every published city leaderboard. */
import { createFileRoute, Link } from "@tanstack/react-router";
import { getModelMeta } from "@workspace/config/models";
import { CheckLayout } from "@/components/check/check-layout";
import { boardName } from "@/lib/city-boards";
import { buildTitle, getAppName } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { publishedBoardsFn } from "@/server/city-boards";

const intro = () => m.boards_page_body({ assistant: getModelMeta("chatgpt").label });

export const Route = createFileRoute("/top/")({
	loader: () => publishedBoardsFn(),
	head: ({ match }) => ({
		meta: [
			{ title: buildTitle(m.city_boards(), { appName: getAppName(match) }) },
			{ name: "description", content: intro() },
		],
	}),
	component: BoardsPage,
});

function BoardsPage() {
	const boards = Route.useLoaderData();
	return (
		<CheckLayout>
			<div className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
				<h1 className="text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
					{m.boards_page_title()}
				</h1>
				<p className="mt-4 max-w-[58ch] text-lg text-pretty text-muted-foreground">{intro()}</p>
				{boards.length === 0 ? (
					<p className="mt-10 border-t pt-6 text-muted-foreground">{m.boards_page_empty()}</p>
				) : (
					<ul className="mt-10 divide-y border-y">
						{boards.map((board) => (
							<li key={board.slug}>
								<Link
									to="/top/$slug"
									params={{ slug: board.slug }}
									className="group flex items-baseline justify-between gap-4 py-4"
								>
									<span className="font-semibold underline-offset-4 group-hover:underline">{boardName(board)}</span>
									<span className="shrink-0 text-sm text-muted-foreground">
										{m.board_businesses({ count: board.businesses })}
									</span>
								</Link>
							</li>
						))}
					</ul>
				)}
			</div>
		</CheckLayout>
	);
}
