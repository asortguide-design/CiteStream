import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBrandId, useResolvedBrandId } from "@/hooks/use-brand-id";
import { useViewer } from "@/hooks/use-route-context";
import { browserTimezone } from "@/lib/viewer-timezone";
import { getOpportunitiesFn, getOpportunitySourcesFn, rewriteOpportunitiesFn } from "@/server/opportunities-fn";

const opportunitiesKeys = {
	all: ["opportunities-report"] as const,
	detail: (brandId: string) => [...opportunitiesKeys.all, brandId] as const,
	sources: (brandId: string) => ["opportunity-sources", brandId] as const,
};

/**
 * Opportunities AEO report. The server returns a stored report and regenerates it
 * only when the latest is stale, so this is held for the session (staleTime:
 * Infinity, no refetch-on-focus) rather than refetched.
 */
export function useOpportunities(brandId?: string) {
	const resolvedBrandId = useResolvedBrandId(brandId);

	const query = useQuery({
		queryKey: opportunitiesKeys.detail(resolvedBrandId || ""),
		queryFn: () =>
			getOpportunitiesFn({
				data: { brandId: resolvedBrandId!, timezone: browserTimezone() },
			}),
		enabled: !!resolvedBrandId,
		staleTime: Number.POSITIVE_INFINITY,
		refetchOnWindowFocus: false,
		retry: false,
	});

	return {
		data: query.data,
		isLoading: query.isLoading,
		error: query.error,
		refetch: query.refetch,
	};
}

/** What the library contributed, by opportunity key. Asked for only by admins; the server refuses anyone else. */
export function useOpportunitySources() {
	const brandId = useBrandId();
	const { isAdmin } = useViewer();
	return useQuery({
		queryKey: opportunitiesKeys.sources(brandId),
		queryFn: () => getOpportunitySourcesFn({ data: { brandId } }),
		enabled: isAdmin,
	});
}

export function useRewriteOpportunities() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => rewriteOpportunitiesFn({ data: { brandId, timezone: browserTimezone() } }),
		onSuccess: (report) => {
			queryClient.setQueryData(opportunitiesKeys.detail(brandId), report);
			return queryClient.invalidateQueries({ queryKey: opportunitiesKeys.sources(brandId) });
		},
	});
}
