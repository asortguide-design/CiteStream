/** /check, the free AI Check. Open to anyone, unless BRAND_CHECK_DAILY_LIMIT switches it off. */
import { createFileRoute, notFound } from "@tanstack/react-router";
import { getModelMeta } from "@workspace/config/models";
import { CheckForm } from "@/components/check/check-form";
import { CheckLayout } from "@/components/check/check-layout";
import { Marked } from "@/components/kit";
import { RichMessage } from "@/components/rich-message";
import { attributionParams } from "@/lib/attribution";
import { getSession } from "@/lib/auth/session";
import { buildTitle, getAppName } from "@/lib/route-head";
import { m } from "@/paraglide/messages";

const assistant = () => getModelMeta("chatgpt").label;

export const Route = createFileRoute("/check/")({
	validateSearch: (search: Record<string, unknown>) => attributionParams(search),
	beforeLoad: async ({ context }) => {
		if (!context.clientConfig?.brandCheck) throw notFound();
		return { signedIn: Boolean(await getSession()) };
	},
	head: ({ match }) => {
		const title = buildTitle(m.free_ai_check(), { appName: getAppName(match) });
		const description = m.check_page_description({ assistant: assistant() });
		return {
			meta: [
				{ title },
				{ name: "description", content: description },
				{ property: "og:title", content: title },
				{ property: "og:description", content: description },
			],
		};
	},
	component: CheckPage,
});

function CheckPage() {
	const { signedIn } = Route.useRouteContext();
	return (
		<CheckLayout signedIn={signedIn}>
			<div className="mx-auto grid max-w-6xl items-start gap-x-16 gap-y-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
				<div>
					<h1 className="text-4xl leading-[1.15] font-bold tracking-tight text-balance sm:text-5xl sm:leading-[1.12]">
						<RichMessage message={m.check_page_title} tags={{ mark: (children) => <Marked>{children}</Marked> }} />
					</h1>
					<p className="mt-6 max-w-[48ch] text-lg text-pretty text-muted-foreground">
						{m.check_page_body({ assistant: assistant() })}
					</p>
				</div>
				<CheckForm />
			</div>
		</CheckLayout>
	);
}
