/** /check/<token>, one check's result. Whoever has the link can open it, which is the point of sharing it. */
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { getModelMeta } from "@workspace/config/models";
import type { CheckView } from "@workspace/lib/brand-check/store";
import { checkScore } from "@workspace/lib/brand-check/types";
import type { ReactNode } from "react";
import { CheckLayout } from "@/components/check/check-layout";
import { CheckNotice } from "@/components/check/check-notice";
import { CheckResultView } from "@/components/check/check-result";
import { getSession } from "@/lib/auth/session";
import { checkHeadline, checkSubject, lookAgain } from "@/lib/brand-check";
import { getAppName } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { openBrandCheckFn } from "@/server/brand-check";

export const Route = createFileRoute("/check/$token")({
	beforeLoad: async () => ({ signedIn: Boolean(await getSession()) }),
	loader: async ({ params }): Promise<CheckView> => {
		const check = await openBrandCheckFn({ data: { token: params.token } });
		if (!check) throw notFound();
		return check;
	},
	head: ({ match, loaderData, params }) => {
		// Kept out of search engines: a check is for the people it is sent to.
		const robots = { name: "robots", content: "noindex" };
		if (loaderData?.status !== "done") return { meta: [{ title: m.free_ai_check() }, robots] };
		const { result } = loaderData;
		const title = checkHeadline(result);
		const { total } = checkScore(result);
		const description = `${checkSubject(result)}. ${m.check_answers_count({ count: checkScore(result).brand, total })}.`;
		const site = match.context.clientConfig?.branding.url.replace(/\/$/, "") ?? "";
		const image = `${site}/api/og/check/${params.token}`;
		return {
			meta: [
				{ title: `${title} · ${getAppName(match)}` },
				robots,
				{ name: "description", content: description },
				{ property: "og:title", content: title },
				{ property: "og:description", content: description },
				{ property: "og:url", content: `${site}/check/${params.token}` },
				{ property: "og:image", content: image },
				{ name: "twitter:title", content: title },
				{ name: "twitter:description", content: description },
				{ name: "twitter:image", content: image },
			],
		};
	},
	component: CheckTokenPage,
	notFoundComponent: () => (
		<Page>
			<CheckNotice title={m.check_not_found()} body={m.check_not_found_body()} again />
		</Page>
	),
});

function Page({ signedIn, children }: { signedIn?: boolean; children: ReactNode }) {
	return (
		<CheckLayout signedIn={signedIn}>
			<div className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">{children}</div>
		</CheckLayout>
	);
}

function CheckTokenPage() {
	const { token } = Route.useParams();
	const { signedIn } = Route.useRouteContext();
	const { data: check } = useQuery({
		queryKey: ["brand-check", token],
		queryFn: () => openBrandCheckFn({ data: { token } }),
		initialData: Route.useLoaderData(),
		staleTime: Number.POSITIVE_INFINITY,
		refetchInterval: ({ state }) => lookAgain(state.data),
	});

	return (
		<Page signedIn={signedIn}>
			{check?.status === "done" ? (
				<CheckResultView token={token} result={check.result} checkedAt={check.checkedAt} />
			) : check?.status === "pending" ? (
				<CheckNotice
					busy
					title={m.check_pending_title({ assistant: getModelMeta("chatgpt").label, website: check.website })}
					body={m.check_pending_body()}
				/>
			) : (
				<CheckNotice title={m.check_failed_title()} body={m.check_failed_body()} again />
			)}
		</Page>
	);
}
