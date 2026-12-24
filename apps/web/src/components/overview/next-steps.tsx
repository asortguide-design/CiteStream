import { Link } from "@tanstack/react-router";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { CATEGORY_LABELS, PRIORITY_LABELS } from "@/components/act/labels";
import { Pill, Section } from "@/components/kit";
import { useBrandId } from "@/hooks/use-brand-id";
import { useNextSteps } from "@/hooks/use-next-steps";
import { useBrandParams } from "@/hooks/use-route-params";
import { m } from "@/paraglide/messages";
import type { NextSteps } from "@/server/next-steps";

const MORE = "text-sm font-medium text-primary underline-offset-4 hover:underline";
const ROW =
	"block px-4 py-2.5 hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

const labelIn = (labels: Record<string, () => string>, key: string | null) => (key ? labels[key]?.() : undefined);

function Step({ item, source }: { item: NextSteps["items"][number]; source: NextSteps["source"] }) {
	const params = useBrandParams();
	const body = (
		<>
			<span className="block text-sm font-medium text-pretty">{item.title}</span>
			<span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
				{item.priority === "high" && <Pill tone="caution">{labelIn(PRIORITY_LABELS, item.priority)}</Pill>}
				{labelIn(CATEGORY_LABELS, item.category)}
				{item.doing && <Pill>{m.in_progress()}</Pill>}
			</span>
		</>
	);
	return source === "board" ? (
		<Link to="/app/org/$org/brand/$brand/actions" params={params} search={{ action: item.id }} className={ROW}>
			{body}
		</Link>
	) : (
		<Link to="/app/org/$org/brand/$brand/opportunities" params={params} className={ROW}>
			{body}
		</Link>
	);
}

export function NextStepsSection() {
	const brandId = useBrandId();
	const params = useBrandParams();
	const { data, isLoading } = useNextSteps(brandId);
	// The rest of the page stands without this list, so a failed load reads like an empty one with the way on.
	const items = data?.items ?? [];
	const more =
		data?.source === "board" ? (
			<Link to="/app/org/$org/brand/$brand/actions" params={params} className={MORE}>
				{m.open_board_count({ count: data.total })}
			</Link>
		) : (
			<Link to="/app/org/$org/brand/$brand/opportunities" params={params} className={MORE}>
				{m.see_opportunities()}
			</Link>
		);
	const description =
		items.length === 0 ? undefined : data?.source === "board" ? m.do_next_from_board() : m.do_next_from_opportunities();
	return (
		<Section title={m.do_next()} description={description} actions={!isLoading && more} flush>
			{isLoading ? (
				<div className="space-y-3 px-4 pb-4">
					<Skeleton className="h-9 w-full" />
					<Skeleton className="h-9 w-full" />
					<Skeleton className="h-9 w-4/5" />
				</div>
			) : items.length === 0 ? (
				<p className="px-4 pb-4 text-sm text-pretty text-muted-foreground">{m.do_next_empty()}</p>
			) : (
				<ol className="divide-y border-t">
					{items.map((item) => (
						<li key={item.id}>
							<Step item={item} source={data?.source ?? "opportunities"} />
						</li>
					))}
				</ol>
			)}
		</Section>
	);
}
