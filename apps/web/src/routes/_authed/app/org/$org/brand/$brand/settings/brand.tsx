import { IconInfoCircle } from "@tabler/icons-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { brandSegment, brandSlugPrefix, normalizeSlug } from "@workspace/lib/app-urls";
import { cleanAndValidateDomain, validateAdditionalDomain } from "@workspace/lib/citations/domain-categories";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { TagsInput } from "@workspace/ui/components/tags-input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { useCallback, useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { CountrySelect } from "@/components/country-picker";
import { LoadFailed, Marked, Section } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { RichMessage } from "@/components/rich-message";
import { SiteIcon } from "@/components/site-icon";
import { SlugField } from "@/components/slug-field";
import { useBrand, useCompetitors } from "@/hooks/use-brands";
import { citationKeys } from "@/hooks/use-citations";
import { dashboardKeys } from "@/hooks/use-dashboard-summary";
import { factsQuery } from "@/hooks/use-facts";
import { useOrganization, useOrganizationsChanged } from "@/hooks/use-organizations";
import { useBrandParams } from "@/hooks/use-route-params";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { updateBrandFn } from "@/server/brands";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/settings/brand")({
	staticData: { crumb: m.brand },
	head: pageHead({ title: m.brand_settings, description: m.manage_brand_name_and_website }),
	component: BrandSettingsPage,
});

type LoadedBrand = NonNullable<ReturnType<typeof useBrand>["data"]>;

/** What tracking this brand amounts to, with a way to each part of it. */
function BrandAtAGlance({ brand }: { brand: LoadedBrand }) {
	const params = useBrandParams();
	const { data: competitors, isLoading: countingRivals } = useCompetitors(brand.id);
	const { data: facts } = useQuery(factsQuery(brand.id));
	const models = new Set((brand.trackedTargets ?? []).map((target) => target.model)).size;
	const rows = [
		{ label: m.prompts(), value: brand.promptCount, to: "/app/org/$org/brand/$brand/settings/prompts" },
		{ label: m.assistants_asked(), value: models, to: "/app/org/$org/brand/$brand/settings/llms" },
		{
			label: m.competitors(),
			value: countingRivals ? undefined : competitors.length,
			to: "/app/org/$org/brand/$brand/settings/competitors",
		},
		{ label: m.facts_on_file(), value: facts?.length, to: "/app/org/$org/brand/$brand/settings/knowledge" },
	] as const;
	return (
		<Section
			title={
				<span className="flex min-w-0 items-center gap-2">
					<SiteIcon domain={brand.website} />
					<Marked className="truncate">{brand.name}</Marked>
				</span>
			}
			flush
		>
			<ul className="divide-y border-t text-sm">
				{rows.map((row) => (
					<li key={row.to}>
						<Link
							to={row.to}
							params={params}
							className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
						>
							{row.label}
							<span className="font-medium tabular-nums">{row.value ?? "-"}</span>
						</Link>
					</li>
				))}
			</ul>
		</Section>
	);
}

function BrandSettingsPage() {
	const { data: brand, isLoading, error: loadError, refetch: refetchBrand } = useBrand();
	const queryClient = useQueryClient();
	const organization = useOrganization();
	const organizationsChanged = useOrganizationsChanged();
	const brandParams = useBrandParams();
	const navigate = useNavigate();
	const writeError = useWriteErrorMessage();
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [error, setError] = useState("");
	const [success, setSuccess] = useState("");
	const [additionalDomains, setAdditionalDomains] = useState<string[]>([]);
	const [aliases, setAliases] = useState<string[]>([]);
	const [slug, setSlug] = useState("");
	const [country, setCountry] = useState<string | null>(null);

	// Reseed the fields when the brand changes server-side, without discarding
	// whatever is being typed in between.
	const [seededFrom, setSeededFrom] = useState<Date | null>(null);
	if (brand && brand.updatedAt !== seededFrom) {
		setSeededFrom(brand.updatedAt);
		setAdditionalDomains(brand.additionalDomains || []);
		setAliases(brand.aliases || []);
		setSlug(brandSegment(brand));
		setCountry(brand.country);
	}

	const validateDomain = useCallback(
		(val: string, current: string[]) => validateAdditionalDomain(val, [brand?.website, ...current]),
		[brand?.website],
	);
	const handleAliasesChange = useCallback((values: string[]) => setAliases(values), []);

	if (isLoading) {
		return (
			<PageHeader title={m.brand()} subtitle={m.brand_settings_subtitle()}>
				<div className="space-y-5" aria-busy="true">
					<Skeleton className="h-24" />
					<Skeleton className="h-96" />
				</div>
			</PageHeader>
		);
	}

	if (!brand) {
		return (
			<PageHeader title={m.brand()} subtitle={m.brand_settings_subtitle()}>
				{loadError ? (
					<LoadFailed onRetry={() => refetchBrand()} />
				) : (
					<p className="text-negative">{m.brand_not_found()}</p>
				)}
			</PageHeader>
		);
	}

	const currentSlug = brandSegment(brand);

	const handleSubmit = async (formData: FormData) => {
		setIsSubmitting(true);
		setError("");
		setSuccess("");

		try {
			const name = formData.get("name") as string;
			const website = formData.get("website") as string;

			const nextSlug = normalizeSlug(slug);
			const slugMoved = nextSlug !== currentSlug;
			await updateBrandFn({
				data: {
					brandId: brand.id,
					name,
					website,
					...(slugMoved && { slug: nextSlug }),
					additionalDomains,
					aliases,
					...(country && { country }),
				},
			});

			// Domain/alias changes affect citation categorization and mention detection
			queryClient.invalidateQueries({ queryKey: citationKeys.all });
			queryClient.invalidateQueries({ queryKey: dashboardKeys.all });

			setSuccess(m.brand_details_updated_successfully());
			await refetchBrand();
			await organizationsChanged(
				slugMoved
					? () =>
							navigate({
								to: "/app/org/$org/brand/$brand/settings/brand",
								params: { ...brandParams, brand: nextSlug },
								replace: true,
							})
					: undefined,
			);
		} catch (err) {
			setError(writeError(err, m.failed_to_save_brand()));
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<PageHeader title={m.brand()} subtitle={m.brand_settings_subtitle()}>
			<div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
				<Section title={m.brand_details()} description={m.brand_details_help()}>
					<form action={handleSubmit} className="max-w-2xl space-y-6">
						<div className="space-y-4">
							<div className="space-y-2">
								<Label htmlFor="name">{m.brand_name()}</Label>
								<Input
									id="name"
									name="name"
									type="text"
									placeholder={m.brand_name()}
									defaultValue={brand.name}
									required
									disabled={isSubmitting}
								/>
								<p className="text-xs text-muted-foreground">{m.enter_your_brands_name()}</p>
							</div>

							<SlugField
								id="brand-slug"
								label={m.brand_slug()}
								prefix={brandSlugPrefix(organization)}
								value={slug}
								onChange={setSlug}
								disabled={isSubmitting}
							/>

							<div className="space-y-2">
								<Label htmlFor="website">{m.website()}</Label>
								<Input
									id="website"
									name="website"
									type="text"
									placeholder={"example.com"}
									defaultValue={brand.website}
									required
									disabled={isSubmitting}
								/>
								<p className="text-xs text-muted-foreground">{m.your_brands_primary_website()}</p>
							</div>

							<div className="space-y-2">
								<Label className="flex items-center gap-1.5">
									{m.additional_domains()}
									<Tooltip>
										<TooltipTrigger
											render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />}
										/>
										<TooltipContent className="max-w-xs text-xs font-normal">
											{m.other_domains_your_brand()}
										</TooltipContent>
									</Tooltip>
								</Label>
								<TagsInput
									value={additionalDomains}
									onValueChange={setAdditionalDomains}
									placeholder={m.add_domain()}
									pasteSplitter={/[\n,\t]+/}
									searchPlaceholder={m.add_domain()}
									maxItems={10}
									normalizeValue={(raw) => cleanAndValidateDomain(raw) ?? raw.trim()}
									onValidate={validateDomain}
								/>
							</div>

							<div className="space-y-2">
								<Label className="flex items-center gap-1.5">
									{m.brand_aliases()}
									<Tooltip>
										<TooltipTrigger
											render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />}
										/>
										<TooltipContent className="max-w-xs text-xs font-normal">
											<RichMessage
												message={m.alternative_names_for_your}
												tags={{ future: (children) => <strong>{children}</strong> }}
											/>
										</TooltipContent>
									</Tooltip>
								</Label>
								<TagsInput
									value={aliases}
									onValueChange={handleAliasesChange}
									placeholder={m.add_alias()}
									searchPlaceholder={m.add_alias()}
									maxItems={10}
								/>
							</div>

							{country && (
								<div className="space-y-2">
									<Label htmlFor="default-country" className="flex items-center gap-1.5">
										{m.default_country()}
										<Tooltip>
											<TooltipTrigger
												render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />}
											/>
											<TooltipContent className="max-w-xs text-xs font-normal">
												{m.the_country_your_prompts()}
											</TooltipContent>
										</Tooltip>
									</Label>
									<CountrySelect
										id="default-country"
										value={country}
										onChange={(next) => next && setCountry(next)}
										disabled={isSubmitting}
										className="w-60"
									/>
								</div>
							)}
						</div>

						<FormError message={error || null} />
						<p role="status" className="text-sm text-positive empty:hidden">
							{success}
						</p>

						<div className="flex gap-2">
							<Button type="submit" disabled={isSubmitting} className="cursor-pointer">
								{isSubmitting ? m.saving() : m.save_changes()}
							</Button>
						</div>
					</form>
				</Section>
				<BrandAtAGlance brand={brand} />
			</div>
		</PageHeader>
	);
}
