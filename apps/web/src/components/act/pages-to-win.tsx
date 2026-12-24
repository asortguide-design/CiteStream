import { IconExternalLink } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { FormError } from "@/components/act/confirm-dialog";
import { EmptyState, LoadFailed, Pill, Section } from "@/components/kit";
import { useAddTarget, usePagesToWin, useTargets } from "@/hooks/use-outreach";
import { useBrandParams } from "@/hooks/use-route-params";
import { channelLabel } from "@/lib/citation-channels";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { PageToWin } from "@/server/outreach-core";

const NAMED_RIVALS = 2;

function rivalNames(rivals: string[]): string {
	const names = rivals.slice(0, NAMED_RIVALS).join(", ");
	const more = rivals.length - NAMED_RIVALS;
	return more > 0 ? m.count_rivals_more({ names, count: more }) : names;
}

export function PageCell({ url, domain, title }: { url: string; domain: string; title: string | null }) {
	return (
		<>
			<span className="font-medium text-pretty">{title ?? domain}</span>
			<a
				href={url}
				target="_blank"
				rel="noopener noreferrer"
				className="mt-0.5 flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
			>
				{domain}
				<IconExternalLink className="size-3" aria-hidden />
				<span className="sr-only">{m.open_page()}</span>
			</a>
		</>
	);
}

function PageRow({ page, targetId }: { page: PageToWin; targetId: string | undefined }) {
	const params = useBrandParams();
	const { mutate: add, isPending, error } = useAddTarget();
	const errorMessage = useWriteErrorMessage();
	const title = page.title ?? page.domain;
	return (
		<TableRow>
			<TableCell className="w-full py-3 pl-4 whitespace-normal sm:min-w-56">
				<PageCell {...page} />
				<p className="mt-1.5 text-xs text-pretty sm:hidden">
					<span className="font-medium tabular-nums">{m.count_answers_without_you({ count: page.missed })}</span>
					<span className="block text-muted-foreground">{rivalNames(page.rivals)}</span>
				</p>
			</TableCell>
			<TableCell className="max-sm:hidden">
				<Pill>{channelLabel(page.category)}</Pill>
			</TableCell>
			<TableCell className="text-right font-medium tabular-nums max-sm:hidden">{page.missed}</TableCell>
			<TableCell className="text-right text-muted-foreground tabular-nums max-sm:hidden">
				{m.of_count_answers({ count: page.named, total: page.answers })}
			</TableCell>
			<TableCell className="min-w-36 whitespace-normal max-sm:hidden">{rivalNames(page.rivals)}</TableCell>
			<TableCell className="pr-4 text-right">
				{targetId ? (
					<Link
						to="/app/org/$org/brand/$brand/outreach"
						params={params}
						search={{ target: targetId, view: "pipeline" }}
						aria-label={m.in_pipeline_open({ title })}
						className={buttonVariants({ variant: "link", size: "sm" })}
					>
						{m.in_pipeline()}
					</Link>
				) : (
					<Button
						variant="outline"
						size="sm"
						disabled={isPending}
						aria-label={m.add_to_pipeline_title({ title })}
						onClick={() => add({ url: page.url, title: page.title })}
					>
						{isPending && <Spinner className="size-3.5" />}
						{m.add_to_pipeline()}
					</Button>
				)}
				<FormError message={error && errorMessage(error, m.couldnt_add_target())} />
			</TableCell>
		</TableRow>
	);
}

export function PagesToWin() {
	const { data: pages, error, refetch } = usePagesToWin();
	const { data: targets } = useTargets();
	if (!pages) return error ? <LoadFailed onRetry={() => refetch()} /> : <Skeleton className="h-80 w-full rounded-lg" />;
	if (pages.length === 0) {
		return <EmptyState title={m.no_pages_to_win()}>{m.no_pages_to_win_detail()}</EmptyState>;
	}
	const targetByUrl = new Map(targets?.map((target) => [target.url, target.id]));
	return (
		<Section flush title={m.pages_to_win()} description={m.pages_to_win_detail()}>
			<Table className="border-t">
				<TableHeader>
					<TableRow>
						<TableHead className="pl-4">{m.page()}</TableHead>
						<TableHead className="max-sm:hidden">{m.category()}</TableHead>
						<TableHead className="text-right max-sm:hidden">{m.answers_without_you()}</TableHead>
						<TableHead className="text-right max-sm:hidden">{m.you_named()}</TableHead>
						<TableHead className="max-sm:hidden">{m.rivals_named()}</TableHead>
						<TableHead className="pr-4">
							<span className="sr-only">{m.pipeline()}</span>
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{pages.map((page) => (
						<PageRow key={page.url} page={page} targetId={targetByUrl.get(page.url)} />
					))}
				</TableBody>
			</Table>
		</Section>
	);
}
