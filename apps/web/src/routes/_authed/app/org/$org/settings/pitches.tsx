/** Settings > Client Pitches: check a business the agency wants to win, and send it the result under the agency's name. */
import { IconPresentation } from "@tabler/icons-react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { orgLinkParams } from "@workspace/lib/app-urls";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Textarea } from "@workspace/ui/components/textarea";
import { type FormEvent, useState } from "react";
import { type CheckError, CheckFields, checkError, Field } from "@/components/check/check-form";
import { CopyField } from "@/components/copy-button";
import { EmptyState } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/prove/confirm-dialog";
import { useOrganization } from "@/hooks/use-organizations";
import { useLooseRouteContext } from "@/hooks/use-route-context";
import { formatLongDate } from "@/lib/chart-utils";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { createPitchFn, deletePitchFn, listPitchesFn } from "@/server/agency";

export const Route = createFileRoute("/_authed/app/org/$org/settings/pitches")({
	loader: ({ context }) => listPitchesFn({ data: { organizationId: context.organization.id } }),
	staticData: { crumb: m.client_pitches },
	head: pageHead({ title: m.client_pitches, description: m.client_pitches_detail }),
	component: PitchesPage,
});

type Pitch = Awaited<ReturnType<typeof listPitchesFn>>["pitches"][number];

function PitchForm({ organizationId, onMade }: { organizationId: string; onMade: () => Promise<void> }) {
	const writeError = useWriteErrorMessage();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<CheckError | null>(null);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		const value = (name: string) => String(new FormData(form).get(name) ?? "");
		setBusy(true);
		setError(null);
		try {
			const made = await createPitchFn({
				data: {
					organizationId,
					website: value("website"),
					city: value("city"),
					rival: value("rival"),
					note: value("note"),
				},
			});
			if (made.token) {
				form.reset();
				await onMade();
			} else {
				setError(made.problem === "pitch_limit" ? { text: m.pitch_limit() } : checkError(made.problem));
			}
		} catch (problem) {
			setError({ text: writeError(problem, m.check_could_not_start()) });
		} finally {
			setBusy(false);
		}
	}

	return (
		<form onSubmit={submit} className="space-y-5 rounded-lg border bg-card p-6">
			<h2 className="text-lg font-semibold">{m.new_pitch()}</h2>
			<CheckFields error={error} websiteLabel={m.pitch_website()} />
			<Field id="pitch-note" label={m.pitch_note()} optional hint={m.pitch_note_hint()}>
				<Textarea id="pitch-note" name="note" rows={3} maxLength={1000} aria-describedby="pitch-note-note" />
			</Field>
			{error && !error.field && (
				<p role="alert" className="text-sm text-destructive">
					{error.text}
				</p>
			)}
			<Button type="submit" disabled={busy} className="w-full">
				{busy ? m.check_starting() : m.pitch_make()}
			</Button>
		</form>
	);
}

function PitchesPage() {
	const { pitches, hasLook } = Route.useLoaderData();
	const organization = useOrganization();
	const router = useRouter();
	const site = useLooseRouteContext().clientConfig?.branding.url.replace(/\/$/, "") ?? "";
	const [deleting, setDeleting] = useState<Pitch | null>(null);

	return (
		<PageHeader title={m.client_pitches()} subtitle={m.client_pitches_detail()}>
			<div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
				<PitchForm organizationId={organization.id} onMade={() => router.invalidate()} />
				<div className="min-w-0 space-y-4">
					{!hasLook && (
						<p className="rounded-md bg-muted px-4 py-3 text-sm text-pretty">
							{m.pitch_no_look()}{" "}
							<Link
								to="/app/org/$org/settings/report-branding"
								params={orgLinkParams(organization)}
								className="font-medium underline underline-offset-4"
							>
								{m.pitch_add_look()}
							</Link>
						</p>
					)}
					{pitches.length === 0 ? (
						<EmptyState icon={IconPresentation} title={m.no_pitches()}>
							{m.no_pitches_detail()}
						</EmptyState>
					) : (
						<ul className="divide-y border-y">
							{pitches.map((pitch) => (
								<li key={pitch.id} className="space-y-3 py-4">
									<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
										<div className="min-w-0">
											<h2 className="truncate font-semibold">{pitch.website}</h2>
											<p className="text-sm text-muted-foreground">
												{[pitch.city, formatLongDate(pitch.createdAt.slice(0, 10))].filter(Boolean).join(" · ")}
											</p>
										</div>
										<div className="flex gap-2">
											<a
												href={`/p/${pitch.token}`}
												target="_blank"
												rel="noreferrer"
												className={buttonVariants({ variant: "outline", size: "sm" })}
											>
												{m.pitch_open()}
											</a>
											<Button variant="ghost" size="sm" onClick={() => setDeleting(pitch)}>
												{m.delete()}
											</Button>
										</div>
									</div>
									<CopyField value={`${site}/p/${pitch.token}`} label={m.pitch_link({ website: pitch.website })} />
								</li>
							))}
						</ul>
					)}
				</div>
			</div>
			<ConfirmDialog
				open={deleting !== null}
				onOpenChange={(open) => !open && setDeleting(null)}
				title={m.pitch_delete_title()}
				description={m.pitch_delete_detail()}
				confirmLabel={m.delete()}
				onConfirm={async () => {
					if (deleting) await deletePitchFn({ data: { organizationId: organization.id, id: deleting.id } });
					await router.invalidate();
				}}
			/>
		</PageHeader>
	);
}
