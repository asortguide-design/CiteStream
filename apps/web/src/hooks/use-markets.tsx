import { useQuery } from "@tanstack/react-query";
import type { LookbackPeriod } from "@/lib/lookback";
import { browserTimezone } from "@/lib/viewer-timezone";
import { getMarketsFn } from "@/server/markets";

export interface MarketsFilters {
	lookback: LookbackPeriod;
	model?: string;
	tags?: string[];
}

export function useMarkets(brandId: string, filters: MarketsFilters) {
	return useQuery({
		queryKey: ["markets", brandId, filters] as const,
		queryFn: () =>
			getMarketsFn({
				data: {
					brandId,
					lookback: filters.lookback,
					model: filters.model,
					tags: filters.tags?.join(","),
					timezone: browserTimezone(),
				},
			}),
		enabled: !!brandId,
		staleTime: 60_000,
		placeholderData: (prev) => prev,
	});
}
