/** The picture shown when a check's link is pasted into WhatsApp, LinkedIn or X. */
import { createFileRoute } from "@tanstack/react-router";
import { getDeployment } from "@workspace/deployment";
import { openCheck } from "@workspace/lib/brand-check/store";
import { m } from "@/paraglide/messages";
import { checkPicture } from "@/server/check-picture";

export const Route = createFileRoute("/api/og/check/$token")({
	server: {
		handlers: {
			GET: async ({ params }) => {
				const check = await openCheck(params.token);
				if (check?.status !== "done") return new Response("Not found", { status: 404 });
				const { branding } = getDeployment();
				const png = await checkPicture(check.result, {
					name: branding.name,
					footer: m.check_card_footer({ address: `${new URL(branding.url).host}/check` }),
				});
				// A finished check never changes, so the picture can be kept.
				return new Response(png, {
					headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, s-maxage=604800" },
				});
			},
		},
	},
});
