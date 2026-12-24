import { IconDots } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { cn } from "@workspace/ui/lib/utils";
import { CATEGORY_LABELS, formatDay, formatDueDay, STATUS_LABELS } from "@/components/act/labels";
import { LiftStatement } from "@/components/act/lift";
import { Pill } from "@/components/kit";
import { type ActionStatus, BOARD_COLUMNS, isOverdue } from "@/lib/action-board";
import { calendarDayInTimezone } from "@/lib/timezone-utils";
import { browserTimezone } from "@/lib/viewer-timezone";
import { m } from "@/paraglide/messages";
import type { BoardAction } from "@/server/actions-core";

export interface RowHandlers {
	onOpen: (id: string) => void;
	onMove: (action: BoardAction, status: ActionStatus) => void;
	onDelete: (action: BoardAction) => void;
}

function DueDate({ action }: { action: BoardAction }) {
	if (action.status === "done") {
		return action.completedAt && <span>{m.done_on_date({ date: formatDay(action.completedAt) })}</span>;
	}
	if (!action.dueOn) return null;
	const date = formatDueDay(action.dueOn);
	return isOverdue(action, calendarDayInTimezone(browserTimezone())) ? (
		<span className="font-medium text-negative">{m.overdue_since_date({ date })}</span>
	) : (
		<span>{m.due_on_date({ date })}</span>
	);
}

function RowMenu({ action, onOpen, onMove, onDelete }: { action: BoardAction } & RowHandlers) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button variant="ghost" size="icon" className="-mr-1.5 -mt-1 size-8 text-muted-foreground">
						<IconDots />
						<span className="sr-only">{m.move_title({ title: action.title })}</span>
					</Button>
				}
			/>
			<DropdownMenuContent align="end" className="w-52">
				{BOARD_COLUMNS.filter((status) => status !== action.status).map((status) => (
					<DropdownMenuItem key={status} onClick={() => onMove(action, status)}>
						{m.move_to_status({ status: STATUS_LABELS[status]() })}
					</DropdownMenuItem>
				))}
				<DropdownMenuSeparator />
				<DropdownMenuItem onClick={() => onOpen(action.id)}>{m.edit()}</DropdownMenuItem>
				{action.status !== "dismissed" && (
					<DropdownMenuItem onClick={() => onMove(action, "dismissed")}>{m.dismiss()}</DropdownMenuItem>
				)}
				<DropdownMenuItem variant="destructive" onClick={() => onDelete(action)}>
					{m.delete()}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

export function ActionRow({ action, ...handlers }: { action: BoardAction } & RowHandlers) {
	const draggable = action.status !== "dismissed";
	return (
		<li
			draggable={draggable}
			onDragStart={(event) => {
				event.dataTransfer.setData("text/plain", action.id);
				event.dataTransfer.effectAllowed = "move";
			}}
			className={cn(
				"flex items-start gap-2 bg-card px-3.5 py-3",
				draggable && "md:cursor-grab md:active:cursor-grabbing",
			)}
		>
			<div className="min-w-0 flex-1">
				<button
					type="button"
					onClick={() => handlers.onOpen(action.id)}
					className="text-left text-sm leading-snug font-medium text-pretty hover:underline"
				>
					{action.title}
				</button>
				<p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
					<span>{CATEGORY_LABELS[action.category]()}</span>
					{action.priority === "high" && action.status !== "done" && <Pill tone="caution">{m.priority_high()}</Pill>}
					<DueDate action={action} />
					{action.assigneeName && <span>{action.assigneeName}</span>}
				</p>
				{action.lift && (
					<div className="mt-2 border-l-2 pl-2.5 text-[0.8125rem] leading-snug">
						<LiftStatement lift={action.lift} />
					</div>
				)}
			</div>
			<RowMenu action={action} {...handlers} />
		</li>
	);
}
