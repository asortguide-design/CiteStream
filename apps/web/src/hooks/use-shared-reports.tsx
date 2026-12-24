import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBrandId } from "@/hooks/use-brand-id";
import type { ReportSection } from "@/lib/report-snapshot";
import { browserTimezone } from "@/lib/viewer-timezone";
import { listSharedReportsFn, previewReportFn, revokeReportFn, shareReportFn } from "@/server/shared-reports";

const sharedReportKeys = {
	all: ["shared-reports"] as const,
	list: (brandId: string) => [...sharedReportKeys.all, "list", brandId] as const,
	preview: (brandId: string, figures: ReportFigures) => [...sharedReportKeys.all, "preview", brandId, figures] as const,
};

export interface ReportFigures {
	from: string;
	to: string;
	sections: ReportSection[];
}

export interface ReportDraft extends ReportFigures {
	title: string;
	note: string;
}

export type SharedReportRow = Awaited<ReturnType<typeof listSharedReportsFn>>[number];

export function useSharedReports() {
	const brandId = useBrandId();
	return useQuery({
		queryKey: sharedReportKeys.list(brandId),
		queryFn: () => listSharedReportsFn({ data: { brandId } }),
	});
}

/** The figures alone: the title and note are laid over them on the page, so typing costs no query. */
export function useReportPreview(figures: ReportFigures, enabled: boolean) {
	const brandId = useBrandId();
	return useQuery({
		queryKey: sharedReportKeys.preview(brandId, figures),
		queryFn: () => previewReportFn({ data: { brandId, title: "-", ...figures, timezone: browserTimezone() } }),
		enabled,
		placeholderData: keepPreviousData,
		staleTime: 60_000,
		retry: false,
	});
}

export function useShareReport() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: ReportDraft & { expiresInDays: 7 | 30 | 90 | null }) =>
			shareReportFn({ data: { brandId, ...input, timezone: browserTimezone() } }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: sharedReportKeys.list(brandId) }),
	});
}

export function useRevokeReport() {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) => revokeReportFn({ data: { brandId, id } }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: sharedReportKeys.list(brandId) }),
	});
}
