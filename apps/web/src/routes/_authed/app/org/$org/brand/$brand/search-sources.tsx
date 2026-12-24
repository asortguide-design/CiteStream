import { createFileRoute } from "@tanstack/react-router";
import { SourcesScreen } from "@/components/search/sources-screen";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/search-sources")({
	staticData: { crumb: m.data_sources },
	head: pageHead({ description: m.data_sources_subtitle }),
	component: SourcesScreen,
});
