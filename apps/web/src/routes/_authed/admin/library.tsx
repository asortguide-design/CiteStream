import { createFileRoute } from "@tanstack/react-router";
import { LibraryScreen } from "@/components/library/library-screen";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_authed/admin/library")({
	staticData: { crumb: m.library },
	head: pageHead({ description: m.library_subtitle }),
	component: LibraryScreen,
});
