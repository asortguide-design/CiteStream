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
import { Spinner } from "@workspace/ui/components/spinner";
import { Textarea } from "@workspace/ui/components/textarea";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { Field } from "@/components/act/field";
import { useChangeFacts } from "@/hooks/use-facts";
import { type FactImport, MAX_STATEMENT, MAX_TOPIC, parseFactLines, toSourceUrl } from "@/lib/facts";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { getFactsFn } from "@/server/facts-fn";

export type Fact = Awaited<ReturnType<typeof getFactsFn>>[number];

export function FactDialog({
	fact,
	topics,
	onClose,
	onSaved,
}: {
	fact?: Fact;
	topics: string[];
	onClose: () => void;
	onSaved: (message: string) => void;
}) {
	const [topic, setTopic] = useState(fact?.topic ?? "");
	const [statement, setStatement] = useState(fact?.statement ?? "");
	const [source, setSource] = useState(fact?.sourceUrl ?? "");
	const [sourceError, setSourceError] = useState<string | null>(null);
	const { mutate: change, isPending, error } = useChangeFacts();
	const errorMessage = useWriteErrorMessage();
	const topicsId = useId();

	const submit = (event: FormEvent) => {
		event.preventDefault();
		const sourceUrl = toSourceUrl(source);
		if (source.trim() && !sourceUrl) {
			setSourceError(m.source_isnt_a_web_address());
			return;
		}
		setSourceError(null);
		const draft = { topic: topic.trim(), statement: statement.trim(), sourceUrl };
		change(fact ? { type: "edit", factId: fact.id, fact: draft } : { type: "add", facts: [draft] }, {
			onSuccess: () => {
				onSaved(fact ? m.fact_saved() : m.fact_added());
				onClose();
			},
		});
	};

	return (
		<Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
			<DialogContent className="sm:max-w-lg">
				<form onSubmit={submit} className="grid min-w-0 gap-4">
					<DialogHeader>
						<DialogTitle>{fact ? m.edit_fact() : m.add_fact()}</DialogTitle>
						<DialogDescription>{fact ? m.edit_fact_detail() : m.add_fact_detail()}</DialogDescription>
					</DialogHeader>
					<Field label={m.topic()}>
						{(id) => (
							<>
								<Input
									id={id}
									required
									maxLength={MAX_TOPIC}
									list={topicsId}
									placeholder={m.topic_example()}
									value={topic}
									onChange={(event) => setTopic(event.target.value)}
								/>
								<datalist id={topicsId}>
									{topics.map((known) => (
										<option key={known} value={known} />
									))}
								</datalist>
							</>
						)}
					</Field>
					<Field label={m.whats_true()} help={m.whats_true_help()}>
						{(id) => (
							<Textarea
								id={id}
								required
								maxLength={MAX_STATEMENT}
								placeholder={m.statement_example()}
								value={statement}
								onChange={(event) => setStatement(event.target.value)}
							/>
						)}
					</Field>
					<Field label={m.source_page_optional()} help={m.source_page_help()}>
						{(id) => (
							<Input
								id={id}
								inputMode="url"
								maxLength={2000}
								value={source}
								aria-invalid={sourceError !== null}
								onChange={(event) => setSource(event.target.value)}
							/>
						)}
					</Field>
					<FormError message={sourceError ?? (error && errorMessage(error, m.couldnt_save_facts()))} />
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
							{m.cancel()}
						</Button>
						<Button type="submit" disabled={isPending || !topic.trim() || !statement.trim()}>
							{isPending && <Spinner className="size-3.5" />}
							{fact ? m.save() : m.add_fact()}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

const SHOWN_LINES = 5;

function ImportPreview({ parsed }: { parsed: FactImport }) {
	return (
		<div role="status" className="space-y-2 text-sm">
			<p className="font-medium">{m.count_facts_ready({ count: parsed.added.length })}</p>
			<ul className="space-y-1 text-muted-foreground empty:hidden">
				{parsed.duplicates > 0 && <li>{m.count_facts_already_there({ count: parsed.duplicates })}</li>}
				{parsed.overLimit > 0 && <li>{m.count_facts_over_limit({ count: parsed.overLimit })}</li>}
				{parsed.unusable.length > 0 && (
					<li>
						{m.count_lines_unusable({ count: parsed.unusable.length })}
						<ul className="mt-1 list-disc pl-5">
							{parsed.unusable.slice(0, SHOWN_LINES).map((line, index) => (
								<li key={`${index}-${line}`} className="wrap-anywhere line-clamp-2">
									{line}
								</li>
							))}
						</ul>
					</li>
				)}
			</ul>
		</div>
	);
}

/** Both ways of adding many facts end here: what will be added, what won't and why, then one button. */
export function ImportFactsDialog({
	existing,
	file,
	onClose,
	onSaved,
}: {
	existing: Fact[];
	/** A CSV already read; without one the dialog asks for pasted lines. */
	file?: FactImport;
	onClose: () => void;
	onSaved: (message: string) => void;
}) {
	const [text, setText] = useState("");
	const { mutate: change, isPending, error } = useChangeFacts();
	const errorMessage = useWriteErrorMessage();
	const parsed = file ?? parseFactLines(text, existing);
	const count = parsed.added.length;

	const save = () =>
		change(
			{ type: "add", facts: parsed.added },
			{
				onSuccess: () => {
					onSaved(m.count_facts_added({ count }));
					onClose();
				},
			},
		);

	let input: ReactNode = null;
	if (!file) {
		input = (
			<Field label={m.facts_one_per_line()} help={m.facts_one_per_line_help()}>
				{(id) => (
					<Textarea
						id={id}
						rows={7}
						className="max-h-72"
						placeholder={m.facts_paste_example()}
						value={text}
						onChange={(event) => setText(event.target.value)}
					/>
				)}
			</Field>
		);
	}

	return (
		<Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{file ? m.import_facts() : m.paste_facts()}</DialogTitle>
					<DialogDescription>{file ? m.import_facts_detail() : m.paste_facts_detail()}</DialogDescription>
				</DialogHeader>
				{input}
				{(file || text.trim()) && <ImportPreview parsed={parsed} />}
				<FormError message={error && errorMessage(error, m.couldnt_save_facts())} />
				<DialogFooter>
					<Button variant="outline" onClick={onClose} disabled={isPending}>
						{m.cancel()}
					</Button>
					<Button onClick={save} disabled={isPending || count === 0}>
						{isPending && <Spinner className="size-3.5" />}
						{count > 0 ? m.add_count_facts({ count }) : m.add_facts()}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
