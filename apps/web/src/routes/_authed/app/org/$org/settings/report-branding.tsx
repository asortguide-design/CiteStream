/** Settings > Report Branding: the agency's own name, logo and contact on shared reports and pitches. */
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { type FormEvent, useRef, useState } from "react";
import { AgencyMark } from "@/components/agency/agency-mark";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/prove/confirm-dialog";
import { WriteErrorMessage } from "@/components/write-error-message";
import { useAppName } from "@/hooks/use-app-name";
import { useOrganization } from "@/hooks/use-organizations";
import { logoFromFile } from "@/lib/logo-file";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { getReportLookFn, removeReportLookFn, saveReportLookFn } from "@/server/agency";

export const Route = createFileRoute("/_authed/app/org/$org/settings/report-branding")({
	loader: ({ context }) => getReportLookFn({ data: { organizationId: context.organization.id } }),
	staticData: { crumb: m.report_branding },
	head: pageHead({ title: m.report_branding, description: m.report_branding_detail }),
	component: ReportBrandingPage,
});

function ReportBrandingPage() {
	const { look, canEdit } = Route.useLoaderData();
	const organization = useOrganization();
	const appName = useAppName();
	const router = useRouter();
	const writeError = useWriteErrorMessage();
	const picker = useRef<HTMLInputElement>(null);
	const [name, setName] = useState(look?.name ?? organization.name);
	const [logo, setLogo] = useState(look?.logo ?? null);
	const [contact, setContact] = useState(look?.contact ?? "");
	const [hideCredit, setHideCredit] = useState(look?.hideCredit ?? false);
	const [busy, setBusy] = useState(false);
	const [saved, setSaved] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [removing, setRemoving] = useState(false);
	const organizationId = organization.id;

	async function pick(file: File | undefined) {
		if (!file) return;
		const picture = await logoFromFile(file);
		setError(picture ? null : m.look_logo_problem());
		if (picture) setLogo(picture);
	}

	async function save(event: FormEvent) {
		event.preventDefault();
		setBusy(true);
		setSaved(false);
		setError(null);
		try {
			await saveReportLookFn({
				data: { organizationId, name: name.trim(), logo, contact: contact.trim(), hideCredit },
			});
			setSaved(true);
			await router.invalidate();
		} catch (problem) {
			setError(writeError(problem, m.look_not_saved()));
		} finally {
			setBusy(false);
		}
	}

	return (
		<PageHeader title={m.report_branding()} subtitle={m.report_branding_detail()}>
			<form onSubmit={save} onChange={() => setSaved(false)} className="max-w-md">
				<fieldset disabled={!canEdit || busy} className="space-y-6">
					<div className="space-y-2">
						<Label htmlFor="look-name">{m.look_name()}</Label>
						<Input id="look-name" value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} />
					</div>
					<div className="space-y-2">
						<Label htmlFor="look-logo">{m.look_logo()}</Label>
						<div className="flex min-h-20 items-center rounded-md border bg-background px-4 py-3">
							<AgencyMark look={{ name: name || organization.name, logo, contact: null, hideCredit }} />
						</div>
						<input
							ref={picker}
							id="look-logo"
							type="file"
							accept="image/*"
							className="sr-only"
							tabIndex={-1}
							onChange={(event) => {
								void pick(event.target.files?.[0]);
								// Cleared, so picking the same file again still counts as a change.
								event.target.value = "";
							}}
						/>
						<div className="flex gap-2">
							<Button type="button" variant="outline" size="sm" onClick={() => picker.current?.click()}>
								{logo ? m.look_change_logo() : m.look_add_logo()}
							</Button>
							{logo && (
								<Button type="button" variant="ghost" size="sm" onClick={() => setLogo(null)}>
									{m.look_remove_logo()}
								</Button>
							)}
						</div>
						<p className="text-sm text-muted-foreground">{m.look_logo_hint()}</p>
					</div>
					<div className="space-y-2">
						<Label htmlFor="look-contact">{m.look_contact()}</Label>
						<Input
							id="look-contact"
							value={contact}
							maxLength={200}
							placeholder="+91 98765 43210"
							aria-describedby="look-contact-hint"
							onChange={(e) => setContact(e.target.value)}
						/>
						<p id="look-contact-hint" className="text-sm text-pretty text-muted-foreground">
							{m.look_contact_hint()}
						</p>
					</div>
					<label htmlFor="look-credit" className="flex cursor-pointer items-start gap-2.5 text-sm">
						<Checkbox
							id="look-credit"
							className="mt-0.5"
							checked={hideCredit}
							onCheckedChange={(on) => {
								setHideCredit(on);
								setSaved(false);
							}}
						/>
						<span>
							<span className="font-medium">{m.look_hide_credit({ appName })}</span>
							<span className="block text-pretty text-muted-foreground">{m.look_hide_credit_detail()}</span>
						</span>
					</label>
					{error && (
						<p role="alert" className="text-sm text-negative">
							<WriteErrorMessage message={error} />
						</p>
					)}
					<div className="flex flex-wrap items-center gap-3">
						<Button type="submit" disabled={!name.trim()}>
							{busy ? m.saving() : m.save()}
						</Button>
						{look && (
							<Button type="button" variant="ghost" onClick={() => setRemoving(true)}>
								{m.look_use_app({ appName })}
							</Button>
						)}
						<span role="status" className="text-sm text-muted-foreground">
							{saved && m.look_saved()}
						</span>
					</div>
				</fieldset>
				{!canEdit && <p className="mt-4 text-sm text-muted-foreground">{m.look_admins_only()}</p>}
			</form>
			<ConfirmDialog
				open={removing}
				onOpenChange={setRemoving}
				title={m.look_remove_title()}
				description={m.look_remove_detail({ appName })}
				confirmLabel={m.remove()}
				onConfirm={async () => {
					await removeReportLookFn({ data: { organizationId } });
					setName(organization.name);
					setLogo(null);
					setContact("");
					setHideCredit(false);
					await router.invalidate();
				}}
			/>
		</PageHeader>
	);
}
