import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { normalizeSlug, ORG_URL_PREFIX } from "@workspace/lib/app-urls";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { SlugField } from "@/components/slug-field";
import { WriteErrorMessage } from "@/components/write-error-message";
import { useOrganization, useOrganizationsChanged } from "@/hooks/use-organizations";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { updateOrganizationFn } from "@/server/organizations";

export const Route = createFileRoute("/_authed/app/org/$org/settings/")({
	head: pageHead({ title: m.organization, description: m.the_organizations_name_and }),
	component: OrganizationSettingsPage,
});

function OrganizationSettingsPage() {
	const organization = useOrganization();
	const organizationsChanged = useOrganizationsChanged();
	const navigate = useNavigate();
	const writeError = useWriteErrorMessage();
	const [name, setName] = useState(organization.name);
	const [slug, setSlug] = useState(organization.slug);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const trimmedName = name.trim();
	const trimmedSlug = normalizeSlug(slug);
	const slugMoved = trimmedSlug !== organization.slug;
	const isDirty = name !== organization.name || slug !== organization.slug;
	const isComplete = trimmedName.length > 0 && trimmedSlug.length > 0;

	async function handleSave(e: React.FormEvent) {
		e.preventDefault();
		if (!isDirty || !isComplete) return;
		setError(null);
		setSaving(true);
		try {
			await updateOrganizationFn({
				data: { organizationId: organization.id, name: trimmedName, ...(slugMoved && { slug: trimmedSlug }) },
			});
			setName(trimmedName);
			setSlug(trimmedSlug);
			await organizationsChanged(
				slugMoved
					? () => navigate({ to: "/app/org/$org/settings", params: { org: trimmedSlug }, replace: true })
					: undefined,
			);
		} catch (err) {
			setError(writeError(err, m.failed_to_save_organization()));
		} finally {
			setSaving(false);
		}
	}

	return (
		<PageHeader title={m.organization()} subtitle={m.the_organizations_name_and()}>
			<form onSubmit={handleSave} className="max-w-sm space-y-4">
				<div className="space-y-2">
					<Label htmlFor="organization-name">{m.organization_name()}</Label>
					<Input id="organization-name" value={name} onChange={(e) => setName(e.target.value)} required />
				</div>

				<SlugField
					id="organization-slug"
					label={m.organization_slug()}
					prefix={ORG_URL_PREFIX}
					value={slug}
					onChange={setSlug}
				/>

				{error && (
					<div role="alert" className="rounded-md bg-negative-soft px-3 py-2 text-sm text-negative">
						<WriteErrorMessage message={error} />
					</div>
				)}

				<Button type="submit" disabled={saving || !isDirty || !isComplete}>
					{saving ? m.saving() : m.save()}
				</Button>
			</form>
		</PageHeader>
	);
}
