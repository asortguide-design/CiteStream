import { Link, useNavigate } from "@tanstack/react-router";
import { CONTENT_FORMATS, type ContentFormat, MAX_DRAFT_QUESTIONS } from "@workspace/lib/content/formats";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Spinner } from "@workspace/ui/components/spinner";
import { Textarea } from "@workspace/ui/components/textarea";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { Field } from "@/components/act/field";
import { FORMAT_LABELS } from "@/components/act/labels";
import { PromptPicker } from "@/components/act/prompt-picker";
import { Section } from "@/components/kit";
import { useCreateDraft, useFactCount } from "@/hooks/use-drafts";
import { useBrandParams } from "@/hooks/use-route-params";
import type { NewDraftSearch } from "@/lib/content-formats";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";

const FORMAT_HELP: Record<ContentFormat, () => string> = {
	comparison: m.format_comparison_help,
	guide: m.format_guide_help,
	faq: m.format_faq_help,
	"landing-page": m.format_landing_page_help,
	listicle: m.format_listicle_help,
};

function FormatPicker({ value, onChange }: { value: ContentFormat; onChange: (format: ContentFormat) => void }) {
	return (
		<fieldset>
			<legend className="mb-1.5 text-sm leading-none font-medium">{m.content_format()}</legend>
			<div className="divide-y overflow-hidden rounded-md border border-input">
				{CONTENT_FORMATS.map((format) => (
					<label
						key={format}
						className={cn(
							"flex cursor-pointer items-baseline gap-2.5 px-3 py-2 text-sm hover:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-inset",
							value === format && "bg-accent",
						)}
					>
						<input
							type="radio"
							name="format"
							value={format}
							checked={value === format}
							onChange={() => onChange(format)}
							className="translate-y-0.5 accent-primary outline-none"
						/>
						<span>
							<span className="font-medium">{FORMAT_LABELS[format]()}</span>{" "}
							<span className="text-muted-foreground">{FORMAT_HELP[format]()}</span>
						</span>
					</label>
				))}
			</div>
		</fieldset>
	);
}

function FactsLine() {
	const params = useBrandParams();
	const { data: count } = useFactCount();
	return (
		<p className="mt-3 text-sm text-pretty">
			{count !== undefined && (count > 0 ? m.count_facts_saved({ count }) : m.no_facts_saved())}{" "}
			<Link
				to="/app/org/$org/brand/$brand/settings/knowledge"
				params={params}
				className="text-primary underline underline-offset-4"
			>
				{m.open_knowledge_base()}
			</Link>
		</p>
	);
}

export function NewDraft({ prefill }: { prefill: NewDraftSearch }) {
	const navigate = useNavigate();
	const [title, setTitle] = useState(prefill.title ?? "");
	const [format, setFormat] = useState<ContentFormat>(prefill.format ?? "guide");
	const [note, setNote] = useState(prefill.note ?? "");
	const [promptIds, setPromptIds] = useState(prefill.prompts?.split(",").slice(0, MAX_DRAFT_QUESTIONS) ?? []);
	const { mutate: create, isPending, error, variables } = useCreateDraft();
	const errorMessage = useWriteErrorMessage();
	const writing = isPending && variables?.mode === "generate";

	const start = (mode: "blank" | "generate") =>
		create(
			{ mode, title, format, note, promptIds, actionId: prefill.action, finding: prefill.finding },
			{ onSuccess: ({ id }) => navigate({ to: ".", search: { draft: id }, replace: true }) },
		);

	return (
		<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
			<Section>
				<fieldset disabled={isPending} className="grid min-w-0 gap-5 pt-1">
					<PromptPicker
						label={m.questions_to_answer()}
						help={m.questions_to_answer_help({ max: MAX_DRAFT_QUESTIONS })}
						selected={promptIds}
						onChange={setPromptIds}
						max={MAX_DRAFT_QUESTIONS}
					/>
					<FormatPicker value={format} onChange={setFormat} />
					<Field label={m.working_title()} help={m.working_title_help()}>
						{(id) => <Input id={id} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} />}
					</Field>
					<Field label={m.note_for_the_draft()} help={m.note_for_the_draft_help()}>
						{(id) => (
							<Textarea id={id} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
						)}
					</Field>
				</fieldset>
				<div className="mt-4 empty:hidden">
					<FormError message={error && errorMessage(error, m.couldnt_write_draft())} />
				</div>
				<div className="mt-5 flex flex-wrap items-center gap-2">
					<Button onClick={() => start("generate")} disabled={isPending || promptIds.length === 0}>
						{writing && <Spinner className="size-3.5" />}
						{writing ? m.writing_draft() : m.write_with_ai()}
					</Button>
					<Button variant="outline" onClick={() => start("blank")} disabled={isPending}>
						{m.start_blank()}
					</Button>
				</div>
				<p role="status" className="mt-2 text-sm text-muted-foreground">
					{writing && m.writing_draft_detail()}
				</p>
			</Section>
			<Section title={m.what_the_draft_uses()}>
				<p className="text-sm text-pretty text-muted-foreground">{m.what_the_draft_uses_detail()}</p>
				<FactsLine />
			</Section>
		</div>
	);
}
