/** /emails/<token>, linked from every update email. No sign-in, so stopping them takes one click. */
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Switch } from "@workspace/ui/components/switch";
import { useState } from "react";
import FullPageCard from "@/components/full-page-card";
import { PRIVATE_LINK_HEADERS } from "@/lib/private-link";
import { m } from "@/paraglide/messages";
import { openEmailChoicesFn, saveEmailChoicesFn } from "@/server/update-emails";

export const Route = createFileRoute("/emails/$token")({
	loader: async ({ params }) => {
		const choices = await openEmailChoicesFn({ data: { token: params.token } });
		if (!choices) throw notFound();
		return choices;
	},
	headers: () => PRIVATE_LINK_HEADERS,
	head: () => ({ meta: [{ title: m.email_updates() }, { name: "robots", content: "noindex, nofollow" }] }),
	component: EmailChoicesPage,
	notFoundComponent: () => <FullPageCard title={m.email_link_not_found()} subtitle={m.email_link_not_found_body()} />,
});

function EmailChoicesPage() {
	const { token } = Route.useParams();
	const { email, ...saved } = Route.useLoaderData();
	const [choices, setChoices] = useState(saved);
	const save = useMutation({
		mutationFn: (next: typeof choices) => saveEmailChoicesFn({ data: { token, ...next } }),
	});
	const change = (part: Partial<typeof choices>) => {
		const next = { ...choices, ...part };
		setChoices(next);
		save.mutate(next, { onError: () => setChoices(choices) });
	};
	const rows = [
		{ key: "weekly", title: m.email_weekly(), detail: m.email_weekly_detail() },
		{ key: "rivalAlerts", title: m.email_rival_alerts(), detail: m.email_rival_alerts_detail() },
	] as const;
	return (
		<FullPageCard title={m.email_updates()} subtitle={m.email_updates_for({ email })}>
			<ul className="divide-y border-y">
				{rows.map(({ key, title, detail }) => (
					<li key={key} className="flex items-start justify-between gap-6 py-4">
						<label htmlFor={key} className="min-w-0 cursor-pointer text-sm">
							<span className="font-medium">{title}</span>
							<span className="mt-0.5 block text-pretty text-muted-foreground">{detail}</span>
						</label>
						<Switch
							id={key}
							checked={choices[key]}
							disabled={save.isPending}
							onCheckedChange={(on) => change({ [key]: on })}
						/>
					</li>
				))}
			</ul>
			<p role="status" className="mt-3 min-h-5 text-sm text-muted-foreground">
				{save.isSuccess && m.email_choices_saved()}
				{save.isError && <span className="text-negative">{m.email_choices_failed()}</span>}
			</p>
		</FullPageCard>
	);
}
