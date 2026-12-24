import { BrandPromptLink } from "@/components/brand-prompt-link";
import { InfoTitle } from "@/components/info-tip";
import { Section } from "@/components/kit";
import { ListPagination, usePagedList } from "@/components/list-pagination";
import { m } from "@/paraglide/messages";

const PAGE_SIZE = 6;

export function ContentGapsCard({
	prompts,
}: {
	prompts: Array<{ id: string; value: string; competitorCitationCount: number; uniqueCompetitors: number }>;
}) {
	const { page, setPage, pageItems, totalItems } = usePagedList(prompts, PAGE_SIZE);

	return (
		<Section
			title={<InfoTitle title={m.content_gaps()}>{m.content_gaps_tooltip()}</InfoTitle>}
			description={m.content_gaps_description()}
		>
			<div className="divide-y divide-border flex-1">
				{pageItems.map((prompt) => (
					<BrandPromptLink key={prompt.id} promptId={prompt.id} className="flex items-start gap-2.5 py-2 group">
						<div className="min-w-0 flex-1">
							<div className="flex items-center gap-1.5">
								<span className="text-sm font-medium truncate text-foreground group-hover:underline">
									{prompt.value}
								</span>
							</div>
							<p className="text-xs text-muted-foreground mt-0.5">
								{m.competitors_cited({ uniqueCompetitors: prompt.uniqueCompetitors })}{" "}
								{m.competitor_cited_brand_not({
									competitorCitationCount: prompt.competitorCitationCount,
								})}
							</p>
						</div>
					</BrandPromptLink>
				))}
			</div>
			<ListPagination page={page} pageSize={PAGE_SIZE} totalItems={totalItems} onPageChange={setPage} />
		</Section>
	);
}
