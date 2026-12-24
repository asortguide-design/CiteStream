import { Link } from "@tanstack/react-router";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { ChangeSentence, changeVerdict, formatChangeFigure } from "@/components/changes/change-copy";
import { EvidenceLink } from "@/components/changes/evidence-link";
import { LoadFailed, Pill, Section } from "@/components/kit";
import { useBrandId } from "@/hooks/use-brand-id";
import { useChanges } from "@/hooks/use-changes";
import type { DashboardFilters } from "@/hooks/use-dashboard-summary";
import { useBrandParams } from "@/hooks/use-route-params";
import { m } from "@/paraglide/messages";

const SHOWN = 3;

export function TopChanges({ filters, brand }: { filters: DashboardFilters; brand: string }) {
	const brandId = useBrandId();
	const params = useBrandParams();
	const { data, isLoading, error, refetch } = useChanges(brandId, filters);
	const changes = data?.changes ?? [];
	return (
		<Section
			title={m.what_changed()}
			description={data?.enoughAnswers ? m.what_changed_since() : undefined}
			actions={
				<Link
					to="/app/org/$org/brand/$brand/changes"
					params={params}
					search={(prev) => prev}
					className="text-sm font-medium text-primary underline-offset-4 hover:underline"
				>
					{changes.length > SHOWN ? m.see_all_count({ count: changes.length }) : m.see_all_changes()}
				</Link>
			}
			flush
		>
			{isLoading ? (
				<div className="space-y-3 px-4 pb-4">
					<Skeleton className="h-9 w-full" />
					<Skeleton className="h-9 w-full" />
					<Skeleton className="h-9 w-4/5" />
				</div>
			) : error && !data ? (
				<div className="px-4 pb-4">
					<LoadFailed onRetry={() => refetch()} />
				</div>
			) : changes.length === 0 || !data ? (
				<p className="px-4 pb-4 text-sm text-pretty text-muted-foreground">
					{data?.enoughAnswers ? m.nothing_changed_much() : m.not_enough_to_compare_short()}
				</p>
			) : (
				<ul className="divide-y border-t">
					{changes.slice(0, SHOWN).map((change) => {
						const verdict = changeVerdict(change);
						return (
							<li key={change.id}>
								<EvidenceLink
									change={change}
									previous={data.previous}
									className="flex items-start justify-between gap-4 px-4 py-2.5 hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
								>
									<span className="min-w-0">
										<span className="block text-sm font-medium text-pretty">
											<ChangeSentence change={change} brand={brand} />
										</span>
										<span className="mt-0.5 block text-xs text-muted-foreground">
											{m.before_and_now({
												before: formatChangeFigure(change, change.before),
												after: formatChangeFigure(change, change.after),
											})}
										</span>
									</span>
									<Pill tone={verdict.tone} className="shrink-0">
										{verdict.label}
									</Pill>
								</EvidenceLink>
							</li>
						);
					})}
				</ul>
			)}
		</Section>
	);
}
