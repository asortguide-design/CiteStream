import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { MAX_COMPETITORS } from "@workspace/lib/constants";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useMemo, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { FormError } from "@/components/act/confirm-dialog";
import { type CompetitorEntry, CompetitorsEditor, newCompetitorEntry } from "@/components/competitors-editor";
import { LoadFailed } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { DiscoveredDomains } from "@/components/trust/discovered-domains";
import { UnsavedChangesBar } from "@/components/unsaved-changes-bar";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand, useCompetitors } from "@/hooks/use-brands";
import { citationKeys } from "@/hooks/use-citations";
import { dashboardKeys } from "@/hooks/use-dashboard-summary";
import { rivalsKey, useRivals } from "@/hooks/use-rivals";
import { MIN_ANSWERS_TO_COMPARE } from "@/lib/personas";
import type { DiscoveredDomain } from "@/lib/rivals";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { createCompetitorFromDomainFn, updateCompetitors } from "@/server/brands";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/settings/competitors")({
	staticData: { crumb: m.competitors },
	head: pageHead({ description: m.manage_your_tracked_competitors }),
	component: CompetitorsSettingsPage,
});

function saveable(competitors: CompetitorEntry[]) {
	return competitors
		.filter((c) => c.name.trim() && c.domains.some((d) => d.trim()))
		.map((c) => ({
			name: c.name.trim(),
			domains: c.domains.map((d) => d.trim()).filter(Boolean),
			aliases: c.aliases.map((a) => a.trim()).filter(Boolean),
		}));
}

function CompetitorsSettingsPage() {
	const brandId = useBrandId();
	const { data: brand, isLoading, refetch: refetchBrand } = useBrand(brandId);
	const { data: rivals } = useRivals();
	const {
		data: existingCompetitors,
		isLoading: competitorsLoading,
		error: loadError,
		refetch: refetchCompetitors,
	} = useCompetitors(brandId);
	const queryClient = useQueryClient();
	const writeError = useWriteErrorMessage();

	const [isSaving, setIsSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState("");
	const [tracking, setTracking] = useState<string | null>(null);
	const [competitors, setCompetitors] = useState<CompetitorEntry[]>([]);

	const [seededFrom, setSeededFrom] = useState<unknown>(null);
	if (!competitorsLoading && !loadError && existingCompetitors !== seededFrom) {
		setSeededFrom(existingCompetitors);
		setCompetitors(
			existingCompetitors.map((c) => ({
				_key: uuidv4(),
				name: c.name,
				domains: c.domains ?? [],
				aliases: c.aliases || [],
				expanded: false,
			})),
		);
	}

	const baseline = useMemo(
		() =>
			existingCompetitors.map((c) => ({
				name: c.name,
				domains: c.domains ?? [],
				aliases: c.aliases || [],
			})),
		[existingCompetitors],
	);
	const pending = saveable(competitors);
	const saved = new Set(baseline.map((competitor) => competitor.name));
	const listed = new Set(competitors.flatMap((competitor) => competitor.domains));
	const enough = (rivals?.answers ?? 0) >= MIN_ANSWERS_TO_COMPARE;
	const isDirty = JSON.stringify(pending) !== JSON.stringify(baseline);

	if (isLoading || competitorsLoading) {
		return (
			<PageHeader title={m.competitors()} subtitle={m.competitors_subtitle()}>
				<Skeleton className="h-72" aria-busy="true" />
			</PageHeader>
		);
	}

	if (!brand || loadError) {
		return (
			<PageHeader title={m.competitors()} subtitle={m.competitors_subtitle()}>
				<LoadFailed onRetry={() => Promise.all([refetchBrand(), refetchCompetitors()])} />
			</PageHeader>
		);
	}

	const applied = async () => {
		queryClient.invalidateQueries({ queryKey: citationKeys.all });
		queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
		queryClient.invalidateQueries({ queryKey: rivalsKey(brand.id) });
		await refetchCompetitors();
	};

	const track = async (found: DiscoveredDomain) => {
		setError(null);
		setNotice("");
		if (isDirty) {
			// Saved with the edits already waiting, which reloading the list would throw away.
			setCompetitors((current) => [...current, newCompetitorEntry({ name: found.name, domains: [found.domain] })]);
			return;
		}
		setTracking(found.domain);
		try {
			await createCompetitorFromDomainFn({ data: { brandId: brand.id, name: found.name, domain: found.domain } });
			await applied();
			setNotice(m.now_tracking({ name: found.name }));
		} catch (err) {
			setError(writeError(err, m.failed_to_save_competitors()));
		} finally {
			setTracking(null);
		}
	};

	const save = async () => {
		setIsSaving(true);
		setError(null);
		setNotice("");
		try {
			await updateCompetitors({ data: { brandId: brand.id, competitors: pending } });
			await applied();
			setNotice(m.competitors_saved());
		} catch (err) {
			setError(writeError(err, m.failed_to_save_competitors()));
		} finally {
			setIsSaving(false);
		}
	};

	return (
		<PageHeader title={m.competitors()} subtitle={m.competitors_subtitle()}>
			<div className="space-y-6">
				<p role="status" className="text-sm text-positive empty:hidden">
					{notice}
				</p>
				{!isDirty && <FormError message={error} />}

				<div className="space-y-3">
					<div className="flex items-end justify-between gap-4 pr-4">
						<p className="text-sm text-muted-foreground">{m.competitor_updates_take_a_few_minutes()}</p>
						<p className="shrink-0 pr-16 text-right text-xs text-muted-foreground max-sm:hidden">
							{m.named_in_answers_30_days()}
						</p>
					</div>
					<CompetitorsEditor
						competitors={competitors}
						onChange={setCompetitors}
						disabled={isSaving}
						brand={
							rivals && {
								name: brand.name,
								website: brand.website,
								visibility: enough ? rivals.brand.visibility : null,
							}
						}
						visibilityOf={rivals && ((name) => (enough && saved.has(name) ? (rivals.visibility[name] ?? 0) : null))}
					/>
				</div>

				{rivals && (
					<DiscoveredDomains
						domains={rivals.discovered.filter((found) => !listed.has(found.domain))}
						onTrack={track}
						tracking={tracking}
						full={competitors.length >= MAX_COMPETITORS || isSaving}
					/>
				)}

				<UnsavedChangesBar
					isDirty={isDirty}
					isSaving={isSaving}
					error={error}
					onSave={save}
					onDiscard={() => {
						setSeededFrom(null);
						setError(null);
					}}
				/>
			</div>
		</PageHeader>
	);
}
