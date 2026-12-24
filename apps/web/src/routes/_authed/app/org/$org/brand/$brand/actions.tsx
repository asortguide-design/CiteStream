import { IconCategory, IconPlus, IconUser } from "@tabler/icons-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { useState } from "react";
import { ActionDialog } from "@/components/act/action-dialog";
import { ActionRow, type RowHandlers } from "@/components/act/action-row";
import { BoardColumns, BoardSkeleton } from "@/components/act/board";
import { ConfirmDialog, FormError } from "@/components/act/confirm-dialog";
import { FilterMenu } from "@/components/act/filter-menu";
import { CATEGORY_LABELS, STATUS_LABELS } from "@/components/act/labels";
import { BeforeAndSince } from "@/components/act/lift";
import { EmptyState, LoadFailed, Section } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { useBoard, useDeleteAction, useMoveAction } from "@/hooks/use-actions";
import { useBrandParams } from "@/hooks/use-route-params";
import { ACTION_CATEGORIES, type ActionCategory, type ActionStatus, compareActions } from "@/lib/action-board";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { Board, BoardAction } from "@/server/actions-core";

const UNASSIGNED = "unassigned";
const ALL = "all";

interface ActionsSearch {
	/** The open action, or "new". */
	action?: string;
	category?: ActionCategory;
	assignee?: string;
	dismissed?: boolean;
}

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/actions")({
	staticData: { crumb: m.action_board },
	validateSearch: (search: Record<string, unknown>): ActionsSearch => ({
		action: typeof search.action === "string" ? search.action : undefined,
		category: ACTION_CATEGORIES.find((category) => category === search.category),
		assignee: typeof search.assignee === "string" ? search.assignee : undefined,
		dismissed: search.dismissed === true || undefined,
	}),
	head: pageHead({ description: m.action_board_subtitle }),
	component: ActionsPage,
});

function matchesFilters(action: BoardAction, { category, assignee }: ActionsSearch): boolean {
	if (category && action.category !== category) return false;
	if (!assignee) return true;
	return assignee === UNASSIGNED ? action.assigneeId === null : action.assigneeId === assignee;
}

function Filters({ board, search }: { board: Board; search: ActionsSearch }) {
	const setSearch = useSetSearch();
	const dismissed = board.actions.filter((action) => action.status === "dismissed").length;
	return (
		<div className="flex flex-wrap items-center gap-2">
			<FilterMenu
				icon={<IconCategory className="size-3.5" />}
				value={search.category}
				options={[
					{ value: ALL, label: m.all_categories() },
					...ACTION_CATEGORIES.map((value) => ({ value, label: CATEGORY_LABELS[value]() })),
				]}
				onChange={(category) => setSearch({ category: category as ActionCategory | undefined })}
			/>
			<FilterMenu
				icon={<IconUser className="size-3.5" />}
				value={search.assignee}
				options={[
					{ value: ALL, label: m.everyone() },
					{ value: UNASSIGNED, label: m.unassigned() },
					...board.members.map((person) => ({ value: person.id, label: person.name })),
				]}
				onChange={(assignee) => setSearch({ assignee })}
			/>
			{(search.dismissed || dismissed > 0) && (
				<Button
					variant="ghost"
					size="sm"
					className="ml-auto"
					onClick={() => setSearch({ dismissed: search.dismissed ? undefined : true })}
				>
					{search.dismissed ? m.back_to_board() : m.dismissed_count({ count: dismissed })}
				</Button>
			)}
		</div>
	);
}

function useSetSearch() {
	const navigate = Route.useNavigate();
	return (patch: ActionsSearch) =>
		navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true, resetScroll: false });
}

function NoActions() {
	const params = useBrandParams();
	return (
		<EmptyState
			title={m.no_actions_yet()}
			action={
				<Link
					to="/app/org/$org/brand/$brand/opportunities"
					params={params}
					className={buttonVariants({ variant: "outline" })}
				>
					{m.see_opportunities()}
				</Link>
			}
		>
			{m.no_actions_yet_detail()}
		</EmptyState>
	);
}

function DismissedList({ actions, ...handlers }: { actions: BoardAction[] } & RowHandlers) {
	return (
		<Section flush title={m.dismissed()} description={m.dismissed_explained()}>
			{actions.length === 0 ? (
				<p className="px-4 pb-4 text-sm text-muted-foreground">{m.no_actions_match()}</p>
			) : (
				<ul className="divide-y border-t">
					{actions.map((action) => (
						<ActionRow key={action.id} action={action} {...handlers} />
					))}
				</ul>
			)}
		</Section>
	);
}

function DeleteActionDialog({ action, onClose }: { action: BoardAction; onClose: () => void }) {
	const { mutate: remove, isPending, error } = useDeleteAction();
	const errorMessage = useWriteErrorMessage();
	return (
		<ConfirmDialog
			open
			onClose={onClose}
			onConfirm={() => remove(action.id, { onSuccess: onClose })}
			title={m.delete_action_title()}
			confirmLabel={m.delete_action()}
			pending={isPending}
			error={error && errorMessage(error, m.couldnt_delete())}
		>
			{m.delete_action_detail({ title: action.title })}
		</ConfirmDialog>
	);
}

function LoadedBoard({ board }: { board: Board }) {
	const search = Route.useSearch();
	const setSearch = useSetSearch();
	const { mutate: move } = useMoveAction();
	const errorMessage = useWriteErrorMessage();
	const [announcement, setAnnouncement] = useState("");
	const [moveError, setMoveError] = useState<string | null>(null);
	const [deleting, setDeleting] = useState<BoardAction | null>(null);

	const matching = board.actions.filter((action) => matchesFilters(action, search));
	const open = board.actions.find((action) => action.id === search.action);

	const onMove = (action: BoardAction, status: ActionStatus) => {
		if (action.status === status) return;
		setMoveError(null);
		setAnnouncement(m.moved_title_to_status({ title: action.title, status: STATUS_LABELS[status]() }));
		move(
			{ actionId: action.id, status },
			{
				onError: (error) => {
					setAnnouncement("");
					setMoveError(errorMessage(error, m.couldnt_move_action()));
				},
			},
		);
	};
	const handlers: RowHandlers = {
		onOpen: (action) => setSearch({ action }),
		onMove,
		onDelete: setDeleting,
	};

	return (
		<div className="space-y-4">
			<FormError message={moveError} />
			<p role="status" className="sr-only">
				{announcement}
			</p>
			{board.actions.length === 0 ? (
				<NoActions />
			) : (
				<>
					{!search.dismissed && (
						<BeforeAndSince
							actions={matching.filter((action) => action.status === "done").sort(compareActions)}
							onOpen={handlers.onOpen}
						/>
					)}
					<Filters board={board} search={search} />
					{search.dismissed ? (
						<DismissedList
							actions={matching.filter((action) => action.status === "dismissed").sort(compareActions)}
							{...handlers}
						/>
					) : (
						<BoardColumns
							actions={matching}
							filtered={Boolean(search.category || search.assignee)}
							onDropAction={(id, status) => {
								const action = board.actions.find((candidate) => candidate.id === id);
								if (action) onMove(action, status);
							}}
							{...handlers}
						/>
					)}
					<p className="text-xs text-muted-foreground">{m.ai_can_make_mistakes()}</p>
				</>
			)}
			{(open || search.action === "new") && (
				<ActionDialog
					key={search.action}
					action={open}
					members={board.members}
					onClose={() => setSearch({ action: undefined })}
				/>
			)}
			{deleting && <DeleteActionDialog action={deleting} onClose={() => setDeleting(null)} />}
		</div>
	);
}

function ActionsPage() {
	const { data: board, error, refetch } = useBoard();
	const setSearch = useSetSearch();

	let content = <BoardSkeleton />;
	if (board) content = <LoadedBoard board={board} />;
	else if (error) content = <LoadFailed onRetry={() => refetch()} />;

	return (
		<PageHeader
			title={m.action_board()}
			subtitle={m.action_board_subtitle()}
			actions={
				<Button onClick={() => setSearch({ action: "new" })} disabled={!board}>
					<IconPlus />
					{m.new_action()}
				</Button>
			}
		>
			{content}
		</PageHeader>
	);
}
