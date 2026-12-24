import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useBrandId } from "@/hooks/use-brand-id";
import { exportActivityFn, getActivityFn } from "@/server/activity-log";

export interface ActivityFilters {
	person?: string;
	area?: string;
	search?: string;
}

export function useActivityLog(filters: ActivityFilters, page: number) {
	const brandId = useBrandId();
	return useQuery({
		queryKey: ["activity-log", brandId, filters, page] as const,
		queryFn: () => getActivityFn({ data: { brandId, ...filters, page } }),
		placeholderData: keepPreviousData,
	});
}

export function useActivityExport(): (filters: ActivityFilters) => ReturnType<typeof exportActivityFn> {
	const brandId = useBrandId();
	return (filters) => exportActivityFn({ data: { brandId, ...filters } });
}
