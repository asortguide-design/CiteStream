import { createFileRoute } from "@tanstack/react-router";
import { AiOverviewsScreen } from "@/components/ai-overviews/screen";
import { pageHead } from "@/lib/route-head";
import { SEARCH_PROVIDERS, type SearchProvider } from "@/lib/search-data";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/ai-overviews")({
	staticData: { crumb: m.google_ai_overviews },
	validateSearch: (search: Record<string, unknown>): { from?: SearchProvider } => ({
		from: SEARCH_PROVIDERS.find((provider) => provider === search.from),
	}),
	head: pageHead({ description: m.ai_overviews_answers_subtitle }),
	component: AiOverviewsRoute,
});

function AiOverviewsRoute() {
	const { from } = Route.useSearch();
	const navigate = Route.useNavigate();
	return (
		<AiOverviewsScreen
			source={from}
			// The other filters stay, so the period is the same on both sides of the switch.
			onSource={(next) => navigate({ search: (previous) => ({ ...previous, from: next }), replace: true })}
		/>
	);
}
