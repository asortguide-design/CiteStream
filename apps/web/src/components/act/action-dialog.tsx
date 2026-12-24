import { Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Spinner } from "@workspace/ui/components/spinner";
import { Textarea } from "@workspace/ui/components/textarea";
import { type FormEvent, useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { useDiscardGuard } from "@/components/act/discard-guard";
import { Field, SelectField } from "@/components/act/field";
import { CATEGORY_LABELS, formatRate, PRIORITY_LABELS, SOURCE_LABELS, STATUS_LABELS } from "@/components/act/labels";
import { LiftStatement } from "@/components/act/lift";
import { PromptPicker } from "@/components/act/prompt-picker";
import { useSaveAction } from "@/hooks/use-actions";
import { useBrandParams } from "@/hooks/use-route-params";
import { ACTION_CATEGORIES, ACTION_PRIORITIES, ACTION_SOURCES } from "@/lib/action-board";
import { draftSearchFor } from "@/lib/content-formats";
import { MIN_ANSWERS } from "@/lib/lift";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { BrandMember } from "@/server/act-scope";
import type { ActionFields, BoardAction } from "@/server/actions-core";

const NOBODY = "";

const BLANK: ActionFields = {
	title: "",
	detail: "",
	category: "creation",
	priority: "medium",
	assigneeId: null,
	dueOn: null,
	promptIds: [],
};

function fieldsOf(action: BoardAction): ActionFields {
	const { title, detail, category, priority, assigneeId, dueOn, promptIds } = action;
	return { title, detail, category, priority, assigneeId, dueOn, promptIds };
}

function Measurement({ action }: { action: BoardAction }) {
	if (action.lift) {
		return (
			<div className="rounded-md border px-3 py-2.5 text-sm">
				<LiftStatement lift={action.lift} />
			</div>
		);
	}
	if (action.status !== "doing" || action.promptIds.length === 0) return null;
	const { baselineVisibility: rate, baselineRuns: count } = action;
	return (
		<p className="rounded-md border px-3 py-2.5 text-sm">
			{rate === null || count === null || count < MIN_ANSWERS
				? m.starting_point_too_few()
				: m.starting_point({ rate: formatRate(rate), count })}
		</p>
	);
}

/** "Opportunities · Doing", or that it's new. */
function summaryOf(action: BoardAction | undefined): string {
	if (!action) return m.new_action_detail();
	const source = ACTION_SOURCES.find((known) => known === action.source);
	const status = STATUS_LABELS[action.status]();
	return source ? `${status}. ${m.from_source({ source: SOURCE_LABELS[source]() })}.` : `${status}.`;
}

function DraftLink({ action }: { action: BoardAction }) {
	const params = useBrandParams();
	if (action.category !== "creation" && action.category !== "existing-content") return null;
	return (
		<Link
			to="/app/org/$org/brand/$brand/content"
			params={params}
			search={draftSearchFor({ ...action, actionId: action.id })}
			className={buttonVariants({ variant: "outline" })}
		>
			{m.write_draft()}
		</Link>
	);
}

export function ActionDialog({
	action,
	members,
	onClose,
}: {
	action?: BoardAction;
	members: BrandMember[];
	onClose: () => void;
}) {
	const [initial] = useState(action ? fieldsOf(action) : BLANK);
	const [fields, setFields] = useState(initial);
	const { requestClose, guard } = useDiscardGuard(JSON.stringify(fields) !== JSON.stringify(initial), onClose);
	const { mutate: save, isPending, error } = useSaveAction();
	const errorMessage = useWriteErrorMessage();
	const set = (patch: Partial<ActionFields>) => setFields((current) => ({ ...current, ...patch }));

	const assignees = [{ value: NOBODY, label: m.unassigned() }, ...members.map((p) => ({ value: p.id, label: p.name }))];
	if (action?.assigneeId && !members.some((person) => person.id === action.assigneeId)) {
		assignees.push({ value: action.assigneeId, label: action.assigneeName ?? m.unassigned() });
	}

	const submit = (event: FormEvent) => {
		event.preventDefault();
		save({ actionId: action?.id, fields }, { onSuccess: onClose });
	};

	return (
		<Dialog open onOpenChange={(open) => !open && !isPending && requestClose()}>
			<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
				<form onSubmit={submit} className="grid min-w-0 gap-4">
					<DialogHeader>
						<DialogTitle>{action ? m.edit_action() : m.new_action()}</DialogTitle>
						<DialogDescription>{summaryOf(action)}</DialogDescription>
					</DialogHeader>
					{action && <Measurement action={action} />}
					<Field label={m.action_title()}>
						{(id) => (
							<Input
								id={id}
								required
								maxLength={200}
								value={fields.title}
								onChange={(event) => set({ title: event.target.value })}
							/>
						)}
					</Field>
					<Field label={m.action_detail()}>
						{(id) => (
							<Textarea
								id={id}
								maxLength={4000}
								className="max-h-40"
								value={fields.detail}
								onChange={(event) => set({ detail: event.target.value })}
							/>
						)}
					</Field>
					<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
						<SelectField
							label={m.category()}
							value={fields.category}
							options={ACTION_CATEGORIES.map((value) => ({ value, label: CATEGORY_LABELS[value]() }))}
							onChange={(category) => set({ category })}
						/>
						<SelectField
							label={m.priority()}
							value={fields.priority}
							options={ACTION_PRIORITIES.map((value) => ({ value, label: PRIORITY_LABELS[value]() }))}
							onChange={(priority) => set({ priority })}
						/>
						<SelectField
							label={m.assignee()}
							value={fields.assigneeId ?? NOBODY}
							options={assignees}
							onChange={(assigneeId) => set({ assigneeId: assigneeId || null })}
						/>
						<Field label={m.due_date()}>
							{(id) => (
								<Input
									id={id}
									type="date"
									className="max-sm:px-2 max-sm:text-sm"
									value={fields.dueOn ?? ""}
									onChange={(event) => set({ dueOn: event.target.value || null })}
								/>
							)}
						</Field>
					</div>
					<PromptPicker
						label={m.linked_questions()}
						help={m.linked_questions_help()}
						selected={fields.promptIds}
						onChange={(promptIds) => set({ promptIds })}
					/>
					<FormError message={error && errorMessage(error, m.couldnt_save_action())} />
					<DialogFooter>
						{action && <DraftLink action={action} />}
						<Button variant="outline" type="button" onClick={requestClose} disabled={isPending} className="sm:ml-auto">
							{m.cancel()}
						</Button>
						<Button type="submit" disabled={isPending || fields.title.trim() === ""}>
							{isPending && <Spinner className="size-3.5" />}
							{action ? m.save() : m.create_action()}
						</Button>
					</DialogFooter>
				</form>
				{guard}
			</DialogContent>
		</Dialog>
	);
}
