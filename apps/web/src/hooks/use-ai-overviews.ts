import { useQuery } from "@tanstack/react-query";
import { useBrandId } from "@/hooks/use-brand-id";
import type { DashboardFilters } from "@/hooks/use-dashboard-summary";
import type { LookbackPeriod } from "@/lib/lookback";
import { browserTimezone } from "@/lib/viewer-timezone";
import { getAiOverviewSourcesFn, getAiOverviewSummaryFn, getAiVisitsFn } from "@/server/ai-overviews";

const keyFor = (brandId: string, ...rest: unknown[]) => ["ai-overviews", brandId, ...rest] as const;

export function useAiOverviewSources() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: keyFor(brandId, "sources"),
		queryFn: () => getAiOverviewSourcesFn({ data: { brandId } }),
	});
}

export function useAiVisits(lookback: LookbackPeriod) {
	const brandId = useBrandId();
	return useQuery({
		queryKey: keyFor(brandId, "visits", lookback),
		queryFn: () => getAiVisitsFn({ data: { brandId, lookback } }),
		// Google adds one day a day, so asking again sooner brings nothing new.
		staleTime: 60 * 60_000,
		// The error says what to fix; repeating the same call wouldn't.
		retry: false,
		refetchOnWindowFocus: false,
		placeholderData: (previous) => previous,
	});
}

export function useAiOverviewSummary(filters: Omit<DashboardFilters, "model">) {
	const brandId = useBrandId();
	return useQuery({
		queryKey: keyFor(brandId, "summary", filters),
		queryFn: () =>
			getAiOverviewSummaryFn({
				data: {
					brandId,
					lookback: filters.lookback,
					tags: filters.tags?.join(","),
					countries: filters.countries?.join(","),
					languages: filters.languages?.join(","),
					timezone: browserTimezone(),
				},
			}),
		staleTime: 30_000,
		refetchInterval: 60_000,
		placeholderData: (previous) => previous,
	});
}
