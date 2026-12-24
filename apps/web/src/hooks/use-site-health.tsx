import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBrandId } from "@/hooks/use-brand-id";
import { checkSiteFn, getSiteAuditsFn } from "@/server/site-health-fn";

const siteAuditKey = (brandId: string) => ["site-audits", brandId] as const;

export function useSiteAudits() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: siteAuditKey(brandId),
		queryFn: () => getSiteAuditsFn({ data: { brandId } }),
		staleTime: 60_000,
	});
}

export function useCheckSite() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => checkSiteFn({ data: { brandId } }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: siteAuditKey(brandId) }),
	});
}
