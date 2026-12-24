import { useQuery } from "@tanstack/react-query";
import { getNextStepsFn } from "@/server/next-steps";

export function useNextSteps(brandId: string) {
	return useQuery({
		queryKey: ["next-steps", brandId] as const,
		queryFn: () => getNextStepsFn({ data: { brandId } }),
		enabled: !!brandId,
		// The board is edited on another page, so coming back has to show it as it is now.
		staleTime: 0,
	});
}
