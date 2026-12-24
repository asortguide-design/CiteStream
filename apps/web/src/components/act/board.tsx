import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { type DragEvent, useState } from "react";
import { ActionRow, type RowHandlers } from "@/components/act/action-row";
import { STATUS_LABELS } from "@/components/act/labels";
import { type ActionStatus, BOARD_COLUMNS, type BoardColumn, compareActions } from "@/lib/action-board";
import { m } from "@/paraglide/messages";
import type { BoardAction } from "@/server/actions-core";

const EMPTY_TEXT: Record<BoardColumn, () => string> = {
	todo: m.todo_empty,
	doing: m.doing_empty,
	done: m.done_empty,
};

function Column({
	status,
	actions,
	filtered,
	className,
	onDropAction,
	...handlers
}: {
	status: BoardColumn;
	actions: BoardAction[];
	filtered: boolean;
	className?: string;
	onDropAction: (id: string, status: ActionStatus) => void;
} & RowHandlers) {
	const [over, setOver] = useState(false);
	const drop = (event: DragEvent) => {
		event.preventDefault();
		setOver(false);
		onDropAction(event.dataTransfer.getData("text/plain"), status);
	};
	return (
		<section
			aria-label={STATUS_LABELS[status]()}
			onDragOver={(event) => {
				event.preventDefault();
				setOver(true);
			}}
			onDragLeave={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
			}}
			onDrop={drop}
			className={cn(
				"min-w-0 self-stretch overflow-hidden rounded-lg border bg-muted/50",
				over && "border-primary bg-accent",
				className,
			)}
		>
			<h2 className="flex items-baseline justify-between border-b bg-card px-3.5 py-2.5 text-[0.9375rem] font-semibold max-md:hidden">
				{STATUS_LABELS[status]()}
				<span className="text-sm font-normal text-muted-foreground tabular-nums">{actions.length}</span>
			</h2>
			{actions.length === 0 ? (
				<p className="px-3.5 py-4 text-sm text-pretty text-muted-foreground">
					{filtered ? m.no_actions_match() : EMPTY_TEXT[status]()}
				</p>
			) : (
				<ul className="divide-y border-b">
					{actions.map((action) => (
						<ActionRow key={action.id} action={action} {...handlers} />
					))}
				</ul>
			)}
		</section>
	);
}

/** Three columns side by side; on a phone, one at a time. */
export function BoardColumns({
	actions,
	filtered,
	onDropAction,
	...handlers
}: {
	actions: BoardAction[];
	filtered: boolean;
	onDropAction: (id: string, status: ActionStatus) => void;
} & RowHandlers) {
	const [shown, setShown] = useState<BoardColumn>("todo");
	const inColumn = (status: BoardColumn) => actions.filter((a) => a.status === status).sort(compareActions);
	return (
		<div>
			<fieldset className="mb-3 grid grid-cols-3 rounded-lg bg-muted p-0.5 text-sm md:hidden">
				<legend className="sr-only">{m.status()}</legend>
				{BOARD_COLUMNS.map((status) => (
					<button
						key={status}
						type="button"
						aria-pressed={shown === status}
						onClick={() => setShown(status)}
						className={cn(
							"rounded-md px-3 py-2",
							shown === status ? "bg-background font-medium shadow-sm" : "text-muted-foreground",
						)}
					>
						{STATUS_LABELS[status]()} <span className="tabular-nums">{inColumn(status).length}</span>
					</button>
				))}
			</fieldset>
			<div className="grid gap-4 md:grid-cols-3">
				{BOARD_COLUMNS.map((status) => (
					<Column
						key={status}
						status={status}
						actions={inColumn(status)}
						filtered={filtered}
						className={shown === status ? undefined : "max-md:hidden"}
						onDropAction={onDropAction}
						{...handlers}
					/>
				))}
			</div>
		</div>
	);
}

export function BoardSkeleton() {
	return (
		<div className="space-y-4">
			<Skeleton className="h-40 w-full rounded-lg" />
			<div className="grid gap-4 md:grid-cols-3">
				{BOARD_COLUMNS.map((status) => (
					<Skeleton key={status} className="h-72 rounded-lg" />
				))}
			</div>
		</div>
	);
}
