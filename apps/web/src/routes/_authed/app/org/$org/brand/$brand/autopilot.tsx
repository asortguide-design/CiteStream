import { createFileRoute } from "@tanstack/react-router";
import { AutopilotScreen } from "@/components/act/autopilot-screen";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/autopilot")({
	staticData: { crumb: m.autopilot },
	head: pageHead({ description: m.autopilot_subtitle }),
	component: AutopilotScreen,
});
