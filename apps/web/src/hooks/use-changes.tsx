import { useQuery } from "@tanstack/react-query";
import type { DashboardFilters } from "@/hooks/use-dashboard-summary";
import { browserTimezone } from "@/lib/viewer-timezone";
import { getChangesFn } from "@/server/changes";

export const changesKeys = {
	list: (brandId: string, filters: DashboardFilters) => ["changes", brandId, filters] as const,
};

export function useChanges(brandId: string, filters: DashboardFilters) {
	return useQuery({
		queryKey: changesKeys.list(brandId, filters),
		queryFn: () =>
			getChangesFn({
				data: {
					brandId,
					lookback: filters.lookback,
					model: filters.model,
					tags: filters.tags?.join(","),
					countries: filters.countries?.join(","),
					languages: filters.languages?.join(","),
					timezone: browserTimezone(),
				},
			}),
		enabled: !!brandId,
		staleTime: 5 * 60_000,
		placeholderData: (prev) => prev,
	});
}
