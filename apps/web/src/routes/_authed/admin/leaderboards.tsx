/** Admin > City Leaderboards: make them, look them over, and publish them. */
import { IconBuildingCommunity } from "@tabler/icons-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Switch } from "@workspace/ui/components/switch";
import { type FormEvent, useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { Field } from "@/components/check/check-form";
import { EmptyState, LoadFailed, Pill } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/prove/confirm-dialog";
import { formatLongDate } from "@/lib/chart-utils";
import { boardName } from "@/lib/city-boards";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import {
	addBoardFn,
	deleteBoardFn,
	hideBusinessFn,
	listBoardsFn,
	publishBoardFn,
	runBoardAgainFn,
} from "@/server/city-boards";

export const Route = createFileRoute("/_authed/admin/leaderboards")({
	staticData: { crumb: m.city_boards },
	head: pageHead({ title: m.city_boards, description: m.city_boards_detail }),
	component: BoardsAdminPage,
});

type Board = Awaited<ReturnType<typeof listBoardsFn>>[number];

const KEY = ["admin", "city-boards"];
const isBusy = ({ status }: Board) => status === "waiting" || status === "running";

function StatusPill({ status }: Pick<Board, "status">) {
	if (status === "waiting") return <Pill>{m.board_waiting()}</Pill>;
	if (status === "running") return <Pill tone="caution">{m.board_running()}</Pill>;
	return status === "failed" ? <Pill tone="negative">{m.board_failed()}</Pill> : null;
}

function NewBoard({ onAdded }: { onAdded: () => Promise<unknown> }) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		const value = (name: string) => String(new FormData(form).get(name) ?? "");
		setBusy(true);
		setError(null);
		try {
			const { added } = await addBoardFn({ data: { city: value("city"), category: value("category") } });
			if (added) form.reset();
			else setError(m.board_exists());
			await onAdded();
		} catch {
			setError(m.board_problem());
		} finally {
			setBusy(false);
		}
	}

	return (
		<form onSubmit={submit} className="space-y-5 rounded-lg border bg-card p-6">
			<h2 className="text-lg font-semibold">{m.board_new()}</h2>
			<Field id="board-category" label={m.board_category()} hint={m.board_category_hint()}>
				<Input id="board-category" name="category" required maxLength={40} aria-describedby="board-category-note" />
			</Field>
			<Field id="board-city" label={m.check_city()} hint={m.board_city_hint()}>
				<Input id="board-city" name="city" required maxLength={40} aria-describedby="board-city-note" />
			</Field>
			<FormError message={error} />
			<Button type="submit" className="w-full" disabled={busy}>
				{m.board_add()}
			</Button>
		</form>
	);
}

function BoardItem({
	board,
	act,
	onDelete,
}: {
	board: Board;
	act: (work: Promise<unknown>) => void;
	onDelete: () => void;
}) {
	const { id, result, hidden } = board;
	const name = boardName(board);
	return (
		<li className="py-5">
			<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<div className="min-w-0">
					<h2 className="flex flex-wrap items-center gap-2 font-semibold">
						{result ? (
							<Link
								to="/top/$slug"
								params={{ slug: board.slug }}
								target="_blank"
								className="underline-offset-4 hover:underline"
							>
								{name}
							</Link>
						) : (
							name
						)}
						<StatusPill status={board.status} />
					</h2>
					<p className="text-sm text-muted-foreground">
						{board.ranAt ? m.board_updated({ date: formatLongDate(board.ranAt.slice(0, 10)) }) : m.board_not_run()}
					</p>
				</div>
				<div className="flex items-center gap-2">
					{result && (
						<label htmlFor={`publish-${id}`} className="mr-2 flex cursor-pointer items-center gap-2 text-sm">
							<Switch
								id={`publish-${id}`}
								aria-label={m.board_publish_named({ name })}
								checked={board.published}
								onCheckedChange={(published) => act(publishBoardFn({ data: { id, published } }))}
							/>
							{m.board_published()}
						</label>
					)}
					<Button
						variant="outline"
						size="sm"
						disabled={isBusy(board)}
						onClick={() => act(runBoardAgainFn({ data: { id } }))}
					>
						{m.board_run_again()}
					</Button>
					<Button variant="ghost" size="sm" onClick={onDelete}>
						{m.delete()}
					</Button>
				</div>
			</div>
			{result && (
				<ul className="mt-3 grid gap-x-8 text-sm sm:grid-cols-2">
					{result.businesses.map((business) => {
						const isHidden = hidden.includes(business.name);
						return (
							<li key={business.name} className="flex items-center gap-3 border-t py-1.5">
								<span
									className={
										isHidden ? "min-w-0 flex-1 truncate text-muted-foreground line-through" : "min-w-0 flex-1 truncate"
									}
								>
									{business.name}
								</span>
								<span className="text-muted-foreground tabular-nums">
									{m.board_count({ count: business.count, total: result.answers })}
								</span>
								<Button
									variant="ghost"
									size="sm"
									aria-label={
										isHidden ? m.board_show_named({ name: business.name }) : m.board_hide_named({ name: business.name })
									}
									onClick={() => act(hideBusinessFn({ data: { id, name: business.name, hide: !isHidden } }))}
								>
									{isHidden ? m.board_show() : m.board_hide()}
								</Button>
							</li>
						);
					})}
				</ul>
			)}
		</li>
	);
}

function BoardsAdminPage() {
	const client = useQueryClient();
	const writeError = useWriteErrorMessage();
	const [error, setError] = useState<string | null>(null);
	const [deleting, setDeleting] = useState<Board | null>(null);
	const {
		data: boards,
		isError,
		refetch,
	} = useQuery({
		queryKey: KEY,
		queryFn: () => listBoardsFn(),
		refetchInterval: ({ state }) => (state.data?.some(isBusy) ? 5000 : false),
	});
	const refresh = () => client.invalidateQueries({ queryKey: KEY });
	const act = (work: Promise<unknown>) => {
		setError(null);
		work.then(refresh, (problem) => setError(writeError(problem, m.that_didnt_work())));
	};

	return (
		<PageHeader title={m.city_boards()} subtitle={m.city_boards_detail()}>
			<div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
				<NewBoard onAdded={refresh} />
				<div className="min-w-0">
					<FormError message={error} />
					{isError ? (
						<LoadFailed onRetry={() => refetch()} />
					) : !boards ? (
						<Skeleton className="h-40 w-full" />
					) : boards.length === 0 ? (
						<EmptyState icon={IconBuildingCommunity} title={m.boards_none()}>
							{m.boards_none_detail()}
						</EmptyState>
					) : (
						<ul className="divide-y border-y">
							{boards.map((board) => (
								<BoardItem key={board.id} board={board} act={act} onDelete={() => setDeleting(board)} />
							))}
						</ul>
					)}
				</div>
			</div>
			<ConfirmDialog
				open={deleting !== null}
				onOpenChange={(open) => !open && setDeleting(null)}
				title={m.board_delete_title()}
				description={m.board_delete_detail()}
				confirmLabel={m.delete()}
				onConfirm={async () => {
					if (deleting) await deleteBoardFn({ data: { id: deleting.id } });
					await refresh();
				}}
			/>
		</PageHeader>
	);
}
