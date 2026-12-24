import { createFileRoute } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { PagesToWin } from "@/components/act/pages-to-win";
import { Pipeline } from "@/components/act/pipeline";
import { TargetDialog } from "@/components/act/target-dialog";
import { PageHeader } from "@/components/page-header";
import { useTargets } from "@/hooks/use-outreach";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";

interface OutreachSearch {
	view?: "pipeline";
	/** The open pipeline entry. */
	target?: string;
}

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/outreach")({
	staticData: { crumb: m.outreach },
	validateSearch: (search: Record<string, unknown>): OutreachSearch => ({
		view: search.view === "pipeline" ? "pipeline" : undefined,
		target: typeof search.target === "string" ? search.target : undefined,
	}),
	head: pageHead({ description: m.outreach_subtitle }),
	component: OutreachPage,
});

function OutreachPage() {
	const { view, target: targetId } = Route.useSearch();
	const navigate = Route.useNavigate();
	const { data: targets } = useTargets();
	const setSearch = (patch: OutreachSearch) =>
		navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true, resetScroll: false });
	const target = targets?.find((candidate) => candidate.id === targetId);

	return (
		<PageHeader title={m.outreach()} subtitle={m.outreach_subtitle()}>
			<Tabs
				value={view ?? "pages"}
				onValueChange={(next) => setSearch({ view: next === "pipeline" ? "pipeline" : undefined })}
				className="gap-4"
			>
				<TabsList>
					<TabsTrigger value="pages">{m.pages_to_win()}</TabsTrigger>
					<TabsTrigger value="pipeline">
						{m.pipeline()}
						{targets && <span className="text-muted-foreground tabular-nums">{targets.length}</span>}
					</TabsTrigger>
				</TabsList>
				<TabsContent value="pages">
					<PagesToWin />
				</TabsContent>
				<TabsContent value="pipeline">
					<Pipeline onOpen={(id) => setSearch({ target: id })} onBrowse={() => setSearch({ view: undefined })} />
				</TabsContent>
			</Tabs>
			{target && <TargetDialog key={target.id} target={target} onClose={() => setSearch({ target: undefined })} />}
		</PageHeader>
	);
}
