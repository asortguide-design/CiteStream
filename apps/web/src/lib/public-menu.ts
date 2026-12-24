import { queryOptions } from "@tanstack/react-query";
import { publicMenuFn } from "@/server/blog";

/** Posts only change with a new deployment, so one answer lasts the whole visit. */
export const publicMenuQuery = queryOptions({
	queryKey: ["public-menu"],
	queryFn: () => publicMenuFn(),
	staleTime: Number.POSITIVE_INFINITY,
});
