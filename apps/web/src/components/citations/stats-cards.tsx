import { InfoFigures } from "@/components/info-figures";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

export function CitationStatsCards({
	brandShare,
	uniqueDomains,
	totalCitations,
}: {
	brandShare: number;
	uniqueDomains: number;
	totalCitations: number;
}) {
	return (
		<InfoFigures
			figures={[
				{ label: m.brand_citation_share(), info: m.the_percentage_of_all(), value: `${brandShare}%`, marked: true },
				{
					label: m.unique_domains(),
					info: m.the_number_of_distinct(),
					value: uniqueDomains.toLocaleString(getLocale()),
				},
				// Kept deliberately simple: the user doesn't need the Google AI Mode search/shopping nuance. Those
				// surfaces point back into Google's own results rather than an external site, so they're left out of
				// this count and broken out in the Google Shopping section.
				{
					label: m.total_citations(),
					info: m.the_total_external_websites(),
					value: totalCitations.toLocaleString(getLocale()),
				},
			]}
		/>
	);
}
