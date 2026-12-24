/** /p/<token>, an agency's pitch: a check of one business, under the agency's name and with its contact. */
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { getModelMeta } from "@workspace/config/models";
import { contactHref } from "@workspace/lib/agency/look";
import { buttonVariants } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { AgencyMark } from "@/components/agency/agency-mark";
import { CheckNotice } from "@/components/check/check-notice";
import { CheckDetails, CheckSummary } from "@/components/check/check-result";
import FullPageCard from "@/components/full-page-card";
import { useAppName } from "@/hooks/use-app-name";
import { checkHeadline, lookAgain } from "@/lib/brand-check";
import { PRIVATE_LINK_HEADERS } from "@/lib/private-link";
import { m } from "@/paraglide/messages";
import { openPitchFn } from "@/server/agency";

export const Route = createFileRoute("/p/$token")({
	loader: async ({ params }) => {
		const pitch = await openPitchFn({ data: { token: params.token } });
		if (!pitch) throw notFound();
		return pitch;
	},
	headers: () => PRIVATE_LINK_HEADERS,
	head: ({ match, loaderData, params }) => {
		const robots = { name: "robots", content: "noindex, nofollow, noarchive" };
		if (!loaderData) return { meta: [{ title: m.pitch_not_found() }, robots] };
		const { check, look } = loaderData;
		const description = m.pitch_prepared_by({ name: look.name });
		if (check.status !== "done") return { meta: [{ title: look.name }, robots] };
		const title = checkHeadline(check.result);
		const site = match.context.clientConfig?.branding.url.replace(/\/$/, "") ?? "";
		const image = `${site}/api/og/pitch/${params.token}`;
		return {
			meta: [
				{ title },
				robots,
				{ name: "description", content: description },
				{ property: "og:title", content: title },
				{ property: "og:description", content: description },
				{ property: "og:site_name", content: look.name },
				{ property: "og:url", content: `${site}/p/${params.token}` },
				{ property: "og:image", content: image },
				{ name: "twitter:title", content: title },
				{ name: "twitter:description", content: description },
				{ name: "twitter:image", content: image },
			],
		};
	},
	component: PitchPage,
	notFoundComponent: () => <FullPageCard title={m.pitch_not_found()} subtitle={m.pitch_not_found_body()} />,
});

function PitchPage() {
	const { token } = Route.useParams();
	const appName = useAppName();
	const { data } = useQuery({
		queryKey: ["pitch", token],
		queryFn: () => openPitchFn({ data: { token } }),
		initialData: Route.useLoaderData(),
		staleTime: Number.POSITIVE_INFINITY,
		refetchInterval: ({ state }) => lookAgain(state.data?.check),
	});
	if (!data) return <FullPageCard title={m.pitch_not_found()} subtitle={m.pitch_not_found_body()} />;
	const { look, note, check } = data;
	const contact = look.contact ? contactHref(look.contact) : null;
	const talk = contact && (
		<a href={contact} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "sm" })}>
			{m.pitch_talk()}
		</a>
	);

	return (
		<div className="flex min-h-svh flex-col">
			<header className="border-b">
				<div className="mx-auto flex min-h-16 max-w-3xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
					<AgencyMark look={look} />
					{talk}
				</div>
			</header>
			<main className="mx-auto w-full max-w-3xl flex-1 space-y-12 px-5 py-12 sm:px-8 sm:py-16">
				{check.status === "done" ? (
					<>
						<CheckSummary result={check.result} checkedAt={check.checkedAt} />
						{note && (
							<section className="rounded-lg bg-muted p-5 sm:p-6">
								<h2 className="font-semibold">{m.pitch_note_from({ name: look.name })}</h2>
								<p className="mt-2 max-w-[65ch] whitespace-pre-line text-pretty break-words">{note}</p>
							</section>
						)}
						<CheckDetails result={check.result} />
						{contact && (
							<section className="rounded-lg bg-rail p-6 text-rail-foreground sm:p-8">
								<h2 className="text-2xl font-bold tracking-tight text-balance">
									{m.pitch_cta({ brand: check.result.brand })}
								</h2>
								<a
									href={contact}
									target="_blank"
									rel="noopener noreferrer"
									className={cn(
										buttonVariants({ size: "lg" }),
										"mt-6 bg-marker text-marker-foreground hover:bg-marker/90",
									)}
								>
									{m.pitch_talk_to({ name: look.name })}
								</a>
							</section>
						)}
					</>
				) : check.status === "pending" ? (
					<CheckNotice
						busy
						title={m.check_pending_title({ assistant: getModelMeta("chatgpt").label, website: check.website })}
						body={m.pitch_pending_body()}
					/>
				) : (
					<CheckNotice title={m.check_failed_title()} body={m.pitch_failed_body()} />
				)}
			</main>
			<footer className="border-t">
				<p className="mx-auto max-w-3xl px-5 py-6 text-sm text-muted-foreground sm:px-8">
					{m.pitch_prepared_by({ name: look.name })}
					{!look.hideCredit && ` ${m.made_with({ appName })}`}
				</p>
			</footer>
		</div>
	);
}
