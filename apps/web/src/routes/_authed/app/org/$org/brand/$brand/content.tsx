import { IconPlus } from "@tabler/icons-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CONTENT_FORMATS } from "@workspace/lib/content/formats";
import { buttonVariants } from "@workspace/ui/components/button";
import { DraftEditor } from "@/components/act/draft-editor";
import { DraftList } from "@/components/act/draft-list";
import { NewDraft } from "@/components/act/new-draft";
import { PageHeader } from "@/components/page-header";
import { useBrandParams } from "@/hooks/use-route-params";
import type { NewDraftSearch } from "@/lib/content-formats";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";

interface ContentSearch extends NewDraftSearch {
	/** The draft open in the editor. */
	draft?: string;
}

const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value) : undefined);

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/content")({
	staticData: { crumb: m.content_studio },
	validateSearch: (search: Record<string, unknown>): ContentSearch => ({
		draft: text(search.draft),
		new: search.new === true || undefined,
		title: text(search.title),
		prompts: text(search.prompts),
		format: CONTENT_FORMATS.find((format) => format === search.format),
		note: text(search.note),
		action: text(search.action),
		finding: text(search.finding),
	}),
	head: pageHead({ description: m.content_studio_subtitle }),
	component: ContentPage,
});

function NewDraftLink() {
	const params = useBrandParams();
	return (
		<Link to="/app/org/$org/brand/$brand/content" params={params} search={{ new: true }} className={buttonVariants()}>
			<IconPlus />
			{m.new_draft()}
		</Link>
	);
}

function ContentPage() {
	const { draft, ...prefill } = Route.useSearch();
	if (draft) return <DraftEditor key={draft} draftId={draft} />;
	return (
		<PageHeader
			title={prefill.new ? m.new_draft() : m.content_studio()}
			subtitle={m.content_studio_subtitle()}
			actions={!prefill.new && <NewDraftLink />}
		>
			{prefill.new ? <NewDraft prefill={prefill} /> : <DraftList newDraft={<NewDraftLink />} />}
		</PageHeader>
	);
}
