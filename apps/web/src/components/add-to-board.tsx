import { Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Spinner } from "@workspace/ui/components/spinner";
import { cn } from "@workspace/ui/lib/utils";
import { WriteErrorMessage } from "@/components/write-error-message";
import { useAddFinding, useFindingsOnBoard } from "@/hooks/use-actions";
import { useBrandParams } from "@/hooks/use-route-params";
import type { ActionCategory, ActionSource } from "@/lib/action-board";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";

export type { ActionCategory, ActionSource };

export interface BoardItem {
	title: string;
	detail?: string;
	category: ActionCategory;
	source: ActionSource;
	/** Stable for the finding, so the button knows it's already on the board. */
	sourceKey: string;
	priority?: "high" | "medium" | "low";
	promptIds?: string[];
}

/** Puts a finding on the Action Board; reads as done once it's there. */
export function AddToBoard({ item, size = "sm" }: { item: BoardItem; size?: "sm" | "default" }) {
	const params = useBrandParams();
	const { data: onBoard, isLoading } = useFindingsOnBoard();
	const { mutate: add, isPending, error } = useAddFinding();
	const errorMessage = useWriteErrorMessage();
	const existing = onBoard?.[item.sourceKey];

	if (existing) {
		return (
			<Link
				to="/app/org/$org/brand/$brand/actions"
				params={params}
				search={{ action: existing.id }}
				className={cn(buttonVariants({ variant: "link", size }), "px-1")}
				aria-label={m.on_the_board_open({ title: item.title })}
			>
				{m.on_the_board()}
			</Link>
		);
	}

	return (
		<span className="inline-flex flex-wrap items-center gap-2">
			<Button
				variant="outline"
				size={size}
				disabled={isLoading || isPending}
				aria-label={m.add_to_board_title({ title: item.title })}
				onClick={() => add(item)}
			>
				{isPending && <Spinner className="size-3.5" />}
				{m.add_to_board()}
			</Button>
			{error && (
				<span role="alert" className="text-xs text-negative">
					<WriteErrorMessage message={errorMessage(error, m.couldnt_add_to_board())} />
				</span>
			)}
		</span>
	);
}
