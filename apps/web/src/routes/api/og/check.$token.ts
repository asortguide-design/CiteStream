/** The picture shown when a check's link is pasted into WhatsApp, LinkedIn or X. */
import { createFileRoute } from "@tanstack/react-router";
import { getDeployment } from "@workspace/deployment";
import { openCheck } from "@workspace/lib/brand-check/store";
import { checkScore } from "@workspace/lib/brand-check/types";
import { renderCheckCard } from "@workspace/og/check-card";
import { OG_FONTS } from "@workspace/og/fonts";
import { renderOgPng } from "@workspace/og/rasterize";
import { OG_HEIGHT, OG_WIDTH } from "@workspace/og/render";
import { checkHeadline, checkSubject } from "@/lib/brand-check";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/api/og/check/$token")({
	server: {
		handlers: {
			GET: async ({ params }) => {
				const check = await openCheck(params.token);
				if (check?.status !== "done") return new Response("Not found", { status: 404 });

				const { result } = check;
				const { branding } = getDeployment();
				const score = checkScore(result);
				const png = await renderOgPng(
					renderCheckCard({
						appName: branding.name,
						headline: checkHeadline(result),
						subject: checkSubject(result),
						sides: [
							{ name: result.brand, count: score.brand, isBrand: true },
							...(result.rival ? [{ name: result.rival, count: score.rival, isBrand: false }] : []),
						],
						total: score.total,
						countLabel: (count) => m.check_answers_count({ count, total: score.total }),
						footer: m.check_card_footer({ address: `${new URL(branding.url).host}/check` }),
					}),
					{ width: OG_WIDTH, height: OG_HEIGHT, fonts: OG_FONTS },
				);
				// A finished check never changes, so the picture can be kept.
				return new Response(png, {
					headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, s-maxage=604800" },
				});
			},
		},
	},
});
