import { useQuery } from "@tanstack/react-query";
import { useBrandId } from "@/hooks/use-brand-id";
import { browserTimezone } from "@/lib/viewer-timezone";
import { getRivalsFn } from "@/server/rivals-fn";

export const rivalsKey = (brandId: string) => ["rivals", brandId] as const;

export function useRivals() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: rivalsKey(brandId),
		queryFn: () => getRivalsFn({ data: { brandId, timezone: browserTimezone() } }),
		staleTime: 60_000,
	});
}
