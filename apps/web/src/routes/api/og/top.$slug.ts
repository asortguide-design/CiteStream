/** The picture shown when a city leaderboard's link is pasted into a chat or a post. */
import { createFileRoute } from "@tanstack/react-router";
import { getDeployment } from "@workspace/deployment";
import { openBoard } from "@workspace/lib/city-boards/store";
import { renderBoardCard } from "@workspace/og/board-card";
import { OG_FONTS } from "@workspace/og/fonts";
import { renderOgPng } from "@workspace/og/rasterize";
import { OG_HEIGHT, OG_WIDTH } from "@workspace/og/render";
import { boardHeadline } from "@/lib/city-boards";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/api/og/top/$slug")({
	server: {
		handlers: {
			GET: async ({ params }) => {
				const board = await openBoard(params.slug);
				if (!board) return new Response("Not found", { status: 404 });
				const { businesses, answers } = board.result;
				const { branding } = getDeployment();
				const png = await renderOgPng(
					renderBoardCard({
						appName: branding.name,
						headline: boardHeadline(board),
						rows: businesses,
						total: answers,
						countLabel: (count) => m.board_count({ count, total: answers }),
						footer: `${new URL(branding.url).host}/top/${board.slug}`,
					}),
					{ width: OG_WIDTH, height: OG_HEIGHT, fonts: OG_FONTS },
				);
				return new Response(png, {
					headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" },
				});
			},
		},
	},
});
