import { Link } from "@tanstack/react-router";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { CONTENT_STATUS_LABELS, FORMAT_LABELS, formatDay } from "@/components/act/labels";
import { EmptyState, LoadFailed, Pill, Section, type Tone } from "@/components/kit";
import { useDraftList } from "@/hooks/use-drafts";
import { useBrandParams } from "@/hooks/use-route-params";
import type { ContentStatus } from "@/lib/content-formats";
import type { PageCitations } from "@/lib/page-reads";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { DraftSummary } from "@/server/content-core";

const STATUS_TONE: Record<ContentStatus, Tone> = { draft: "neutral", review: "caution", published: "positive" };

export function StatusPill({ status }: { status: ContentStatus }) {
	return <Pill tone={STATUS_TONE[status]}>{CONTENT_STATUS_LABELS[status]()}</Pill>;
}

export function citationText({ recent, total }: PageCitations): string {
	if (total === 0) return m.not_cited_yet();
	return recent > 0 ? m.cited_count_30_days({ count: recent }) : m.cited_before_not_recently({ count: total });
}

function DraftRow({ draft }: { draft: DraftSummary }) {
	const params = useBrandParams();
	return (
		<TableRow>
			<TableCell className="w-full min-w-56 py-3 pl-4 whitespace-normal">
				<Link
					to="/app/org/$org/brand/$brand/content"
					params={params}
					search={{ draft: draft.id }}
					className="font-medium text-pretty hover:underline"
				>
					{draft.title}
				</Link>
				<p className="mt-0.5 text-xs text-muted-foreground">
					{draft.citations
						? citationText(draft.citations)
						: draft.gaps > 0 && m.count_gaps_to_fill({ count: draft.gaps })}
				</p>
			</TableCell>
			<TableCell>
				<StatusPill status={draft.status} />
			</TableCell>
			<TableCell className="text-muted-foreground">{FORMAT_LABELS[draft.format]()}</TableCell>
			<TableCell className="text-right tabular-nums">{draft.promptIds.length}</TableCell>
			<TableCell className="text-right tabular-nums">{draft.words.toLocaleString(getLocale())}</TableCell>
			<TableCell className="pr-4 text-right text-muted-foreground">{formatDay(draft.updatedAt)}</TableCell>
		</TableRow>
	);
}

export function DraftList({ newDraft }: { newDraft: React.ReactNode }) {
	const { data: drafts, error, refetch } = useDraftList();
	if (!drafts)
		return error ? <LoadFailed onRetry={() => refetch()} /> : <Skeleton className="h-64 w-full rounded-lg" />;
	if (drafts.length === 0) {
		return (
			<EmptyState title={m.no_drafts_yet()} action={newDraft}>
				{m.no_drafts_yet_detail()}
			</EmptyState>
		);
	}
	return (
		<Section flush>
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead className="pl-4">{m.drafts()}</TableHead>
						<TableHead>{m.status()}</TableHead>
						<TableHead>{m.content_format()}</TableHead>
						<TableHead className="text-right">{m.questions()}</TableHead>
						<TableHead className="text-right">{m.words()}</TableHead>
						<TableHead className="pr-4 text-right">{m.last_edited()}</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{drafts.map((draft) => (
						<DraftRow key={draft.id} draft={draft} />
					))}
				</TableBody>
			</Table>
		</Section>
	);
}
