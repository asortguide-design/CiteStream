import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBrandId } from "@/hooks/use-brand-id";
import type { Currency } from "@/lib/money";
import type { ValueInputs } from "@/lib/prompt-value";
import { browserTimezone } from "@/lib/viewer-timezone";
import {
	clearPromptValueFn,
	estimatePromptValuesFn,
	getPromptValuesFn,
	savePromptValuesFn,
	saveValueSettingsFn,
} from "@/server/value";

const promptValueKey = (brandId: string) => ["prompt-value", brandId] as const;

export function usePromptValues() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: promptValueKey(brandId),
		queryFn: () => getPromptValuesFn({ data: { brandId, timezone: browserTimezone() } }),
		staleTime: 30_000,
	});
}

export function usePromptValueWrites() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	const onSuccess = () => queryClient.invalidateQueries({ queryKey: promptValueKey(brandId) });
	return {
		save: useMutation({
			mutationFn: (values: (ValueInputs & { promptId: string })[]) => savePromptValuesFn({ data: { brandId, values } }),
			onSuccess,
		}),
		clear: useMutation({
			mutationFn: (promptId: string) => clearPromptValueFn({ data: { brandId, promptId } }),
			onSuccess,
		}),
		settings: useMutation({
			mutationFn: (settings: { currency: Currency; clickRate: number }) =>
				saveValueSettingsFn({ data: { brandId, ...settings } }),
			onSuccess,
		}),
		estimate: useMutation({ mutationFn: () => estimatePromptValuesFn({ data: { brandId } }), onSuccess }),
	};
}
