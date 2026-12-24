import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ContentFormat } from "@workspace/lib/content/formats";
import { useBrandId } from "@/hooks/use-brand-id";
import type { WordpressType } from "@/lib/wordpress";
import {
	connectWordpressFn,
	disconnectWordpressFn,
	getAutopilotFn,
	getWordpressFn,
	queuePagesFn,
	removePageFn,
	retryPageFn,
	saveAutopilotFn,
} from "@/server/autopilot";
import type { Autopilot } from "@/server/autopilot-core";

const autopilotKey = (brandId: string) => ["autopilot", brandId] as const;
const wordpressKey = (brandId: string) => ["wordpress", brandId] as const;

export function useAutopilot() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: autopilotKey(brandId),
		queryFn: () => getAutopilotFn({ data: { brandId } }),
		// The worker moves pages along while this is open.
		refetchInterval: 60_000,
	});
}

export type SettingsChange = Partial<
	Pick<Autopilot["settings"], "planOn" | "pagesPerDay" | "signalsOn" | "signalDrafts">
>;

export function useAutopilotWrites() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	const onSuccess = () => queryClient.invalidateQueries({ queryKey: autopilotKey(brandId) });
	return {
		save: useMutation({
			mutationFn: (change: SettingsChange) => saveAutopilotFn({ data: { brandId, change } }),
			onSuccess,
		}),
		queue: useMutation({
			mutationFn: (input: { promptIds: string[]; format: ContentFormat | null; note: string }) =>
				queuePagesFn({ data: { brandId, ...input } }),
			onSuccess,
		}),
		remove: useMutation({
			mutationFn: (pageId: string) => removePageFn({ data: { brandId, pageId } }),
			onSuccess,
		}),
		retry: useMutation({
			mutationFn: (pageId: string) => retryPageFn({ data: { brandId, pageId } }),
			onSuccess,
		}),
	};
}

export function useWordpress() {
	const brandId = useBrandId();
	return useQuery({ queryKey: wordpressKey(brandId), queryFn: () => getWordpressFn({ data: { brandId } }) });
}

export interface WordpressForm {
	url: string;
	username: string;
	password: string;
	postType: WordpressType;
}

export function useWordpressWrites() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	const onSuccess = () => {
		queryClient.invalidateQueries({ queryKey: wordpressKey(brandId) });
		queryClient.invalidateQueries({ queryKey: ["content-drafts", brandId] });
	};
	return {
		connect: useMutation({
			mutationFn: (form: WordpressForm) => connectWordpressFn({ data: { brandId, ...form } }),
			onSuccess,
			// The variables hold a password, which has no business staying in memory.
			gcTime: 0,
		}),
		disconnect: useMutation({ mutationFn: () => disconnectWordpressFn({ data: { brandId } }), onSuccess }),
	};
}
