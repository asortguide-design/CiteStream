import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useBrandId } from "@/hooks/use-brand-id";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { shouldRefresh, type TrafficWindow } from "@/lib/traffic";
import type { TrafficRow } from "@/lib/traffic-csv";
import { browserTimezone } from "@/lib/viewer-timezone";
import { connectTrafficFn, disconnectTrafficFn, getTrafficFn, importTrafficFn, syncTrafficFn } from "@/server/traffic";

const trafficKey = (brandId: string) => ["ai-traffic", brandId] as const;

export function useTraffic(days: TrafficWindow) {
	const brandId = useBrandId();
	return useQuery({
		queryKey: [...trafficKey(brandId), days],
		queryFn: () => getTrafficFn({ data: { brandId, days, timezone: browserTimezone() } }),
		placeholderData: keepPreviousData,
		staleTime: 60_000,
	});
}

export function useTrafficWrites() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	const onSuccess = () => queryClient.invalidateQueries({ queryKey: trafficKey(brandId) });
	return {
		connect: useMutation({
			mutationFn: (input: { propertyId: string; keyFile: string }) => connectTrafficFn({ data: { brandId, ...input } }),
			onSuccess,
			// The variables hold a private key, which has no business staying in memory.
			gcTime: 0,
		}),
		sync: useMutation({ mutationFn: () => syncTrafficFn({ data: { brandId } }), onSuccess }),
		disconnect: useMutation({
			mutationFn: (deleteVisits: boolean) => disconnectTrafficFn({ data: { brandId, deleteVisits } }),
			onSuccess,
		}),
		importRows: useMutation({
			mutationFn: (rows: TrafficRow[]) => importTrafficFn({ data: { brandId, rows } }),
			onSuccess,
		}),
	};
}

/** Brings a connection up to date when its page is opened, once per visit. */
export function useAutoRefresh(
	connection: Parameters<typeof shouldRefresh>[0] | null | undefined,
	sync: ReturnType<typeof useTrafficWrites>["sync"],
): void {
	const readOnly = useDeploymentFeatures()?.readOnly ?? false;
	const tried = useRef(false);
	const { mutate } = sync;
	useEffect(() => {
		if (!connection || readOnly || tried.current || !shouldRefresh(connection, Date.now())) return;
		tried.current = true;
		mutate();
	}, [connection, readOnly, mutate]);
}
