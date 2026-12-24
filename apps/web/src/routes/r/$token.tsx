/**
 * A shared report, open to anyone holding its link and to every deployment mode. It loads the frozen
 * snapshot and nothing else, and a wrong, expired or revoked link all end on the same page.
 */
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { AgencyMark } from "@/components/agency/agency-mark";
import { Logo } from "@/components/logo";
import { ReportView } from "@/components/prove/report-view";
import { useAppName } from "@/hooks/use-app-name";
import { PRIVATE_LINK_HEADERS } from "@/lib/private-link";
import { m } from "@/paraglide/messages";
import { openSharedReportFn } from "@/server/shared-reports";

const PRIVATE_META = [
	{ name: "robots", content: "noindex, nofollow, noarchive" },
	{ name: "referrer", content: "no-referrer" },
];

const PRINT_CSS = `@media print {
	@page { size: A4; margin: 15mm 14mm; }
	html { font-size: 13.5px; }
	.tsqd-parent-container, [data-testid="tanstack_devtools"] { display: none !important; }
}`;

export const Route = createFileRoute("/r/$token")({
	loader: async ({ params }) => {
		const shared = await openSharedReportFn({ data: { token: params.token } });
		if (!shared) throw notFound();
		return { report: shared.snapshot, look: shared.look };
	},
	staleTime: Number.POSITIVE_INFINITY,
	headers: () => PRIVATE_LINK_HEADERS,
	head: ({ loaderData }) => {
		const title = loaderData?.report.title ?? m.report_not_available();
		const description = m.shared_report_description();
		return {
			meta: [
				{ title },
				...PRIVATE_META,
				{ name: "description", content: description },
				{ property: "og:title", content: title },
				{ property: "og:description", content: description },
				{ name: "twitter:title", content: title },
				{ name: "twitter:description", content: description },
			],
		};
	},
	component: SharedReportPage,
	notFoundComponent: ReportNotAvailable,
});

function SharedReportPage() {
	const { report, look } = Route.useLoaderData();
	const appName = useAppName();
	const { clientConfig } = Route.useRouteContext();
	// An agency that hides our name hides our free check with it.
	const check = clientConfig?.brandCheck && !look?.hideCredit;
	return (
		<div className="min-h-svh bg-muted/60 print:bg-background">
			<style>{PRINT_CSS}</style>
			<div className="mx-auto max-w-[52rem] sm:px-6 sm:py-8 print:max-w-none print:p-0">
				<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-3 sm:px-0 sm:pt-0 sm:pb-4 print:hidden">
					{look ? <AgencyMark look={look} /> : <Logo />}
					<div className="flex items-center gap-2">
						<Button variant="outline" size="sm" onClick={() => window.print()}>
							{m.print_or_save_pdf()}
						</Button>
						{/* Whoever reads this report has a brand of their own. `ref` lets us count who came from one. */}
						{check && (
							<Link to="/check" search={{ ref: "report" }} className={buttonVariants({ size: "sm" })}>
								{m.check_your_brand()}
							</Link>
						)}
					</div>
				</div>
				<main className="border-y bg-background px-5 py-8 sm:rounded-lg sm:border sm:px-12 sm:py-11 print:border-0 print:p-0">
					<ReportView
						report={report}
						madeWith={appName}
						look={look}
						checkUrl={check ? checkAddress(clientConfig.branding.url) : undefined}
					/>
				</main>
			</div>
		</div>
	);
}

const checkAddress = (site: string) => `${site.replace(/\/$/, "")}/check?ref=report`;

function ReportNotAvailable() {
	return (
		<div className="grid min-h-svh place-items-center bg-muted/60 p-6">
			<main className="w-full max-w-md rounded-lg border bg-background p-8">
				<Logo />
				<h1 className="mt-6 text-xl font-semibold">{m.report_not_available()}</h1>
				<p className="mt-2 text-pretty text-muted-foreground">{m.report_not_available_detail()}</p>
			</main>
		</div>
	);
}
