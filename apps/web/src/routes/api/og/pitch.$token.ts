/** The picture for a pitch's link, under the agency's name. */
import { createFileRoute } from "@tanstack/react-router";
import { openPitch } from "@workspace/lib/agency/pitches";
import { m } from "@/paraglide/messages";
import { checkPicture } from "@/server/check-picture";

export const Route = createFileRoute("/api/og/pitch/$token")({
	server: {
		handlers: {
			GET: async ({ params }) => {
				const pitch = await openPitch(params.token);
				if (pitch?.check.status !== "done") return new Response("Not found", { status: 404 });
				const { name } = pitch.look;
				const png = await checkPicture(pitch.check.result, { name, footer: m.pitch_prepared_by({ name }) });
				// Kept only briefly: the agency can change its name or delete the pitch.
				return new Response(png, {
					headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300" },
				});
			},
		},
	},
});
