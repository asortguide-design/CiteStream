import { useQuery } from "@tanstack/react-query";
import { getRunSourcesFn } from "@/server/run-sources";

/** The numbered sources of the answers on screen, by run id. */
export function useRunSources(brandId: string, runIds: string[]) {
	return useQuery({
		queryKey: ["run-sources", brandId, runIds] as const,
		queryFn: () => getRunSourcesFn({ data: { brandId, runIds } }),
		enabled: !!brandId && runIds.length > 0,
		// What an answer cited never changes.
		staleTime: Number.POSITIVE_INFINITY,
		placeholderData: (prev) => prev,
	});
}
