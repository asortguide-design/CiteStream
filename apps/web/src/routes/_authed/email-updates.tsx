/** The account menu's way to the email choices: finds the signed-in person's own link and opens it. */
import { createFileRoute, redirect } from "@tanstack/react-router";
import { myEmailTokenFn } from "@/server/update-emails";

export const Route = createFileRoute("/_authed/email-updates")({
	beforeLoad: async () => {
		throw redirect({ to: "/emails/$token", params: { token: await myEmailTokenFn() } });
	},
});
