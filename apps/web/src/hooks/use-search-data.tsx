import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SearchData, SearchKind } from "@workspace/lib/search-data/types";
import { useBrandId } from "@/hooks/use-brand-id";
import type { SearchProvider, SearchView } from "@/lib/search-data";
import type { ProofMethod } from "@/server/search-console";
import {
	checkSearchFn,
	connectConsoleFn,
	disconnectConsoleFn,
	getBacklinksFn,
	getKeywordsFn,
	getSearchSourcesFn,
	importSearchFn,
	setSearchSourceFn,
} from "@/server/search-data-fn";

const allKey = (brandId: string) => ["search-data", brandId] as const;
const searchKey = (brandId: string, kind: SearchKind) => [...allKey(brandId), kind] as const;

export function useKeywords(view: SearchView) {
	const brandId = useBrandId();
	return useQuery({
		queryKey: [...searchKey(brandId, "keywords"), view],
		queryFn: () => getKeywordsFn({ data: { brandId, ...view } }),
		staleTime: 60_000,
	});
}

export function useBacklinks(view: SearchView) {
	const brandId = useBrandId();
	return useQuery({
		queryKey: [...searchKey(brandId, "backlinks"), view],
		queryFn: () => getBacklinksFn({ data: { brandId, ...view } }),
		staleTime: 60_000,
	});
}

export function useSearchWrites(kind: SearchKind, domain: string | undefined) {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	const onSuccess = () => queryClient.invalidateQueries({ queryKey: searchKey(brandId, kind) });
	return {
		check: useMutation({
			mutationFn: (provider: SearchProvider) => checkSearchFn({ data: { brandId, kind, provider, domain } }),
			onSuccess,
		}),
		importFile: useMutation({
			mutationFn: (result: SearchData) => importSearchFn({ data: { brandId, domain, result } }),
			onSuccess,
		}),
	};
}

export function useSearchSources() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: [...allKey(brandId), "sources"],
		queryFn: () => getSearchSourcesFn({ data: { brandId } }),
	});
}

export function useSourceWrites() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	const onSuccess = () => queryClient.invalidateQueries({ queryKey: allKey(brandId) });
	return {
		turn: useMutation({
			mutationFn: (input: { provider: SearchProvider; on: boolean }) =>
				setSearchSourceFn({ data: { brandId, ...input } }),
			onSuccess,
		}),
		connect: useMutation({
			mutationFn: (input: { keyFile: string; method?: ProofMethod }) =>
				connectConsoleFn({ data: { brandId, ...input } }),
			onSuccess: (result) => {
				if (!result.connected) return;
				// The Google AI Overviews page opens on this source once it is connected.
				queryClient.invalidateQueries({ queryKey: ["ai-overviews", brandId] });
				return onSuccess();
			},
			// The variables hold a private key, which has no business staying in memory.
			gcTime: 0,
		}),
		disconnect: useMutation({ mutationFn: () => disconnectConsoleFn({ data: { brandId } }), onSuccess }),
	};
}
