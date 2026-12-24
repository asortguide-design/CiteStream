import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import { FormError } from "@/components/act/confirm-dialog";
import { EmptyState } from "@/components/kit";
import { OpportunitiesReport } from "@/components/opportunities-report";
import { PageHeader } from "@/components/page-header";
import { useBrandId } from "@/hooks/use-brand-id";
import { useOpportunities, useRewriteOpportunities } from "@/hooks/use-opportunities";
import { useViewer } from "@/hooks/use-route-context";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/opportunities")({
	staticData: { crumb: m.opportunities },
	validateSearch: (search: Record<string, unknown>): { category?: string } => ({
		category: typeof search.category === "string" ? search.category : undefined,
	}),
	head: pageHead({ description: m.ai_generated_opportunities_to }),
	component: OpportunitiesPage,
});

function OpportunitiesPage() {
	const brandId = useBrandId();
	const { data, isLoading, error, refetch } = useOpportunities(brandId);

	const { isAdmin } = useViewer();
	const rewrite = useRewriteOpportunities();

	let content: React.ReactNode;
	if (isLoading) {
		content = <LoadingState />;
	} else if (error) {
		content = (
			<EmptyState
				title={m.couldnt_write_opportunities()}
				action={
					<Button variant="outline" onClick={() => refetch()}>
						{m.try_again()}
					</Button>
				}
			>
				{m.couldnt_write_opportunities_detail()}
			</EmptyState>
		);
	} else if (!data?.report || data.reason === "insufficient-data") {
		content = <EmptyState title={m.not_enough_answers_yet()}>{m.not_enough_answers_detail()}</EmptyState>;
	} else {
		content = <OpportunitiesReport report={data.report} />;
	}

	return (
		<PageHeader
			title={m.opportunities()}
			subtitle={m.opportunities_subtitle()}
			actions={
				isAdmin &&
				data?.report && (
					<Button variant="outline" disabled={rewrite.isPending} onClick={() => rewrite.mutate()}>
						{rewrite.isPending && <Spinner className="size-3.5" />}
						{m.update_now()}
					</Button>
				)
			}
		>
			<FormError message={rewrite.isError ? m.couldnt_update_report() : null} />
			{data?.report && data.lastEvaluatedAt && (
				<p className="mb-4 text-sm text-muted-foreground">
					{m.checked_on_date({
						date: new Date(data.lastEvaluatedAt).toLocaleDateString(getLocale(), { month: "long", day: "numeric" }),
					})}
				</p>
			)}
			{content}
		</PageHeader>
	);
}

function LoadingState() {
	return (
		<div className="space-y-4">
			<div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
				<Spinner />
				{m.analyzing_your_citation_landscape()}
			</div>
			<Skeleton className="h-32 w-full rounded-lg" />
			<Skeleton className="h-80 w-full rounded-lg" />
		</div>
	);
}
