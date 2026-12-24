import { Button } from "@workspace/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Spinner } from "@workspace/ui/components/spinner";
import { TagsInput } from "@workspace/ui/components/tags-input";
import { Textarea } from "@workspace/ui/components/textarea";
import { type FormEvent, useId, useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { Field } from "@/components/act/field";
import { formatNumber } from "@/components/trust/format";
import { QuestionPicker } from "@/components/trust/question-picker";
import { type PersonaChange, useChangePersonas, useDraftWordings, useQuestionCost } from "@/hooks/use-personas";
import { MAX_PERSONA_QUESTIONS, MAX_WORDING, type PersonaDraft } from "@/lib/personas";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { PersonaChoice, PersonaView, PromptFate } from "@/server/personas";

const MAX_PRIORITIES = 6;
const DIALOG_CLASS = "max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl";

function PersonaFields({ draft, onChange }: { draft: PersonaDraft; onChange: (draft: PersonaDraft) => void }) {
	return (
		<div className="grid gap-4">
			<div className="grid gap-4 sm:grid-cols-2">
				<Field label={m.name()} help={m.persona_name_help()}>
					{(id) => (
						<Input
							id={id}
							required
							maxLength={60}
							placeholder={m.persona_name_example()}
							value={draft.name}
							onChange={(event) => onChange({ ...draft, name: event.target.value })}
						/>
					)}
				</Field>
				<Field label={m.who_they_are()} help={m.who_they_are_help()}>
					{(id) => (
						<Input
							id={id}
							required
							maxLength={120}
							placeholder={m.who_they_are_example()}
							value={draft.role}
							onChange={(event) => onChange({ ...draft, role: event.target.value })}
						/>
					)}
				</Field>
			</div>
			<div className="space-y-1.5">
				<Label>{m.what_they_care_about()}</Label>
				<TagsInput
					value={draft.priorities}
					onValueChange={(priorities) => onChange({ ...draft, priorities: priorities.map((p) => p.slice(0, 80)) })}
					placeholder={m.add_something_they_weigh()}
					searchPlaceholder={m.add_something_they_weigh()}
					emptyText={m.type_and_press_enter()}
					maxItems={MAX_PRIORITIES}
				/>
				<p className="text-xs text-muted-foreground">{m.what_they_care_about_help()}</p>
			</div>
		</div>
	);
}

interface Wording {
	sourcePromptId: string;
	question: string;
	text: string;
	written: boolean;
}

function WordingReview({ wordings, onChange }: { wordings: Wording[]; onChange: (wordings: Wording[]) => void }) {
	const idPrefix = useId();
	const unwritten = wordings.filter((wording) => !wording.written).length;
	return (
		<div className="space-y-4">
			{unwritten > 0 && (
				<p className="rounded-md border px-3 py-2.5 text-sm text-pretty">
					{unwritten === wordings.length ? m.wordings_are_simple() : m.count_wordings_simple({ count: unwritten })}
				</p>
			)}
			<ol className="space-y-4">
				{wordings.map((wording, index) => (
					<li key={wording.sourcePromptId} className="space-y-1.5">
						<Label htmlFor={`${idPrefix}-${index}`} className="block leading-snug font-normal text-muted-foreground">
							{wording.question}
						</Label>
						<Textarea
							id={`${idPrefix}-${index}`}
							rows={2}
							maxLength={MAX_WORDING}
							value={wording.text}
							onChange={(event) =>
								onChange(wordings.map((other, i) => (i === index ? { ...other, text: event.target.value } : other)))
							}
						/>
					</li>
				))}
			</ol>
		</div>
	);
}

function CostNote({ questions }: { questions: number }) {
	const { data: cost } = useQuestionCost();
	if (!cost || questions === 0) return null;
	return (
		<p className="text-sm text-pretty text-muted-foreground">
			{m.persona_questions_cost({ count: questions, runs: formatNumber(cost.perDay * questions) })}{" "}
			{cost.allowance &&
				m.persona_questions_allowance({ used: cost.allowance.used, max: cost.allowance.max, count: questions })}
		</p>
	);
}

const BLANK: PersonaDraft = { name: "", role: "", priorities: [] };
const isComplete = (draft: PersonaDraft) =>
	draft.name.trim() !== "" && draft.role.trim() !== "" && draft.priorities.length > 0;

interface PersonaStep {
	wordings: Wording[] | null;
	draft: PersonaDraft;
	picked: string[];
	persona?: PersonaView;
}

function canContinue({ wordings, draft, picked, persona }: PersonaStep): boolean {
	if (wordings) return wordings.every((wording) => wording.text.trim() !== "");
	return persona ? picked.length > 0 : isComplete(draft);
}

function nextStepLabel({ wordings, picked, persona }: Omit<PersonaStep, "draft">): string {
	if (wordings) return m.start_tracking_count({ count: wordings.length });
	return persona || picked.length > 0 ? m.write_their_version() : m.save_persona();
}

function PersonaDialogHeader({ persona, reviewing }: { persona?: PersonaView; reviewing: boolean }) {
	const start = persona ? m.add_questions_detail() : m.new_persona_detail();
	return (
		<DialogHeader>
			<DialogTitle>{persona ? m.add_questions_for({ name: persona.name }) : m.new_persona()}</DialogTitle>
			<DialogDescription>{reviewing ? m.review_wordings_detail() : start}</DialogDescription>
		</DialogHeader>
	);
}

/**
 * Describes a persona and words its questions: a new one, or more questions for
 * one that exists. The wordings are shown for editing before anything is saved.
 */
export function PersonaDialog({
	persona,
	choices,
	onClose,
	onSaved,
}: {
	persona?: PersonaView;
	choices: PersonaChoice[];
	onClose: () => void;
	onSaved: (id: string, message: string) => void;
}) {
	const [draft, setDraft] = useState<PersonaDraft>(persona ?? BLANK);
	const [picked, setPicked] = useState<string[]>([]);
	const [wordings, setWordings] = useState<Wording[] | null>(null);
	const write = useDraftWordings();
	const save = useChangePersonas();
	const errorMessage = useWriteErrorMessage();
	const pending = write.isPending || save.isPending;
	const room = MAX_PERSONA_QUESTIONS - (persona?.questions.length ?? 0);
	const taken = new Set(persona?.questions.map((question) => question.sourcePromptId));
	const { name, role, priorities } = draft;

	const saveWordings = (chosen: Wording[]) => {
		const values = chosen.map(({ sourcePromptId, text }) => ({ sourcePromptId, value: text.trim() }));
		const change: PersonaChange = persona
			? { type: "add-questions", personaId: persona.id, wordings: values }
			: { type: "create", persona: { name, role, priorities }, wordings: values };
		save.mutate(change, {
			onSuccess: ({ id }) => {
				onSaved(id, persona ? m.count_questions_added({ count: values.length }) : m.persona_created({ name }));
				onClose();
			},
		});
	};

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (wordings) saveWordings(wordings);
		else if (picked.length === 0) saveWordings([]);
		else
			write.mutate(
				{ persona: { name, role, priorities }, promptIds: picked },
				{ onSuccess: (written) => setWordings(written) },
			);
	};

	return (
		<Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
			<DialogContent className={DIALOG_CLASS}>
				<form onSubmit={submit} className="grid min-w-0 gap-4">
					<PersonaDialogHeader persona={persona} reviewing={wordings !== null} />
					{wordings && <WordingReview wordings={wordings} onChange={setWordings} />}
					{!wordings && !persona && <PersonaFields draft={draft} onChange={setDraft} />}
					{!wordings && (
						<QuestionPicker
							choices={choices.filter((choice) => !taken.has(choice.id))}
							selected={picked}
							onChange={setPicked}
							max={room}
						/>
					)}
					<CostNote questions={wordings?.length ?? picked.length} />
					<FormError message={save.error && errorMessage(save.error, m.couldnt_save_persona())} />
					<FormError message={write.error && errorMessage(write.error, m.couldnt_write_wordings())} />
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							disabled={pending}
							onClick={() => (wordings ? setWordings(null) : onClose())}
						>
							{wordings ? m.back() : m.cancel()}
						</Button>
						<Button type="submit" disabled={pending || !canContinue({ wordings, draft, picked, persona })}>
							{pending && <Spinner className="size-3.5" />}
							{nextStepLabel({ wordings, picked, persona })}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

export function EditPersonaDialog({
	persona,
	onClose,
	onSaved,
}: {
	persona: PersonaView;
	onClose: () => void;
	onSaved: (id: string, message: string) => void;
}) {
	const [draft, setDraft] = useState<PersonaDraft>({
		name: persona.name,
		role: persona.role,
		priorities: persona.priorities,
	});
	const { mutate: change, isPending, error } = useChangePersonas();
	const errorMessage = useWriteErrorMessage();

	const submit = (event: FormEvent) => {
		event.preventDefault();
		change(
			{ type: "edit", personaId: persona.id, persona: draft },
			{
				onSuccess: ({ id }) => {
					onSaved(id, m.persona_saved());
					onClose();
				},
			},
		);
	};

	return (
		<Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
			<DialogContent className={DIALOG_CLASS}>
				<form onSubmit={submit} className="grid min-w-0 gap-4">
					<DialogHeader>
						<DialogTitle>{m.edit_persona()}</DialogTitle>
						<DialogDescription>{m.edit_persona_detail()}</DialogDescription>
					</DialogHeader>
					<PersonaFields draft={draft} onChange={setDraft} />
					<FormError message={error && errorMessage(error, m.couldnt_save_persona())} />
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
							{m.cancel()}
						</Button>
						<Button type="submit" disabled={isPending || !isComplete(draft)}>
							{isPending && <Spinner className="size-3.5" />}
							{m.save()}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

const FATES: { value: PromptFate; label: () => string; detail: () => string }[] = [
	{ value: "pause", label: m.stop_asking_them, detail: m.stop_asking_them_detail },
	{ value: "keep", label: m.keep_asking_them, detail: m.keep_asking_them_detail },
	{ value: "delete", label: m.delete_with_answers, detail: m.delete_with_answers_detail },
];

export function DeletePersonaDialog({
	persona,
	onClose,
	onDeleted,
}: {
	persona: PersonaView;
	onClose: () => void;
	onDeleted: (message: string) => void;
}) {
	const [fate, setFate] = useState<PromptFate>("pause");
	const { mutate: change, isPending, error } = useChangePersonas();
	const errorMessage = useWriteErrorMessage();
	const name = useId();
	const count = persona.questions.length;

	return (
		<Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{m.delete_persona_title({ name: persona.name })}</DialogTitle>
					<DialogDescription>
						{count > 0 ? m.delete_persona_detail({ count }) : m.delete_persona_no_questions()}
					</DialogDescription>
				</DialogHeader>
				{count > 0 && (
					<fieldset className="space-y-2">
						<legend className="sr-only">{m.what_happens_to_questions()}</legend>
						{FATES.map((option) => (
							<label key={option.value} className="flex cursor-pointer items-start gap-2.5 text-sm">
								<input
									type="radio"
									name={name}
									value={option.value}
									checked={fate === option.value}
									onChange={() => setFate(option.value)}
									className="mt-0.75 size-4 shrink-0 accent-primary"
								/>
								<span>
									<span className="font-medium">{option.label()}</span>
									<span className="block text-pretty text-muted-foreground">{option.detail()}</span>
								</span>
							</label>
						))}
					</fieldset>
				)}
				<FormError message={error && errorMessage(error, m.couldnt_delete())} />
				<DialogFooter>
					<Button variant="outline" onClick={onClose} disabled={isPending}>
						{m.cancel()}
					</Button>
					<Button
						variant="destructive"
						disabled={isPending}
						onClick={() =>
							change(
								{ type: "delete", personaId: persona.id, prompts: fate },
								{
									onSuccess: () => {
										onDeleted(m.persona_deleted({ name: persona.name }));
										onClose();
									},
								},
							)
						}
					>
						{isPending && <Spinner className="size-3.5" />}
						{m.delete_persona()}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
