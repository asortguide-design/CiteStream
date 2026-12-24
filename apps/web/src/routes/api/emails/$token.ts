/** Where Gmail's own Unsubscribe button posts to (RFC 8058). Opened as a page, it leads to the choices instead. */
import { createFileRoute } from "@tanstack/react-router";
import { savePreferences } from "@workspace/lib/updates/preferences";

export const Route = createFileRoute("/api/emails/$token")({
	server: {
		handlers: {
			POST: async ({ params }) => {
				await savePreferences(params.token, { weekly: false, rivalAlerts: false });
				// The same answer for a wrong link, so it can't be used to find real ones.
				return new Response(null, { status: 200 });
			},
			// A GET changes nothing: mail scanners open every link in an email.
			GET: ({ params }) =>
				new Response(null, { status: 302, headers: { Location: `/emails/${encodeURIComponent(params.token)}` } }),
		},
	},
});
