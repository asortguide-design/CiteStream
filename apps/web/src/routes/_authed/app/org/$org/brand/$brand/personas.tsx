import { IconUsers } from "@tabler/icons-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { type ReactNode, useState } from "react";
import { EmptyState, LoadFailed } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { AnswersDialog } from "@/components/trust/answers-dialog";
import { DeletePersonaDialog, EditPersonaDialog, PersonaDialog } from "@/components/trust/persona-dialogs";
import { PersonaComparison, PersonaQuestions } from "@/components/trust/persona-tables";
import { usePersonas } from "@/hooks/use-personas";
import { useBrandParams } from "@/hooks/use-route-params";
import { MAX_PERSONAS, PERSONA_TAG } from "@/lib/personas";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import type { PersonaChoice, PersonaQuestion, PersonaView } from "@/server/personas";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/personas")({
	staticData: { crumb: m.personas },
	head: pageHead({ description: m.personas_subtitle }),
	component: PersonasPage,
});

type Open = { dialog: "new" | "questions" | "edit" | "delete" } | { dialog: "answers"; question: PersonaQuestion };

function PersonaDialogs({
	open,
	selected,
	choices,
	onClose,
	onSaved,
	onDeleted,
}: {
	open: Open;
	selected: PersonaView | undefined;
	choices: PersonaChoice[];
	onClose: () => void;
	onSaved: (id: string, message: string) => void;
	onDeleted: (message: string) => void;
}) {
	if (open.dialog === "new") return <PersonaDialog choices={choices} onClose={onClose} onSaved={onSaved} />;
	if (!selected) return null;
	switch (open.dialog) {
		case "questions":
			return <PersonaDialog persona={selected} choices={choices} onClose={onClose} onSaved={onSaved} />;
		case "edit":
			return <EditPersonaDialog persona={selected} onClose={onClose} onSaved={onSaved} />;
		case "delete":
			return <DeletePersonaDialog persona={selected} onClose={onClose} onDeleted={onDeleted} />;
		case "answers":
			return <AnswersDialog persona={selected} question={open.question} onClose={onClose} />;
	}
}

function PersonasPage() {
	const params = useBrandParams();
	const { data, isError, refetch } = usePersonas();
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [open, setOpen] = useState<Open | null>(null);
	const [saved, setSaved] = useState("");
	const personas = data?.personas ?? [];
	const choices = data?.choices ?? [];
	const selected = personas.find((persona) => persona.id === selectedId) ?? personas[0];
	const show = (next: Open) => {
		setSaved("");
		setOpen(next);
	};
	const onSaved = (id: string, message: string) => {
		setSelectedId(id);
		setSaved(message);
	};

	let body: ReactNode = (
		<div className="space-y-5" aria-busy="true">
			<Skeleton className="h-56" />
			<Skeleton className="h-72" />
		</div>
	);
	if (isError) body = <LoadFailed onRetry={() => refetch()} />;
	else if (data && choices.length === 0 && personas.length === 0) {
		body = (
			<EmptyState
				icon={IconUsers}
				title={m.track_questions_first()}
				action={
					<Link to="/app/org/$org/brand/$brand/settings/prompts" params={params} className={buttonVariants()}>
						{m.add_questions()}
					</Link>
				}
			>
				{m.track_questions_first_detail()}
			</EmptyState>
		);
	} else if (data && !selected) {
		body = (
			<EmptyState
				icon={IconUsers}
				title={m.no_personas_yet()}
				action={<Button onClick={() => show({ dialog: "new" })}>{m.new_persona()}</Button>}
			>
				{m.no_personas_yet_detail()}
			</EmptyState>
		);
	} else if (selected) {
		body = (
			<>
				<PersonaComparison personas={personas} selectedId={selected.id} onSelect={setSelectedId} />
				<PersonaQuestions
					persona={selected}
					onCompare={(question) => show({ dialog: "answers", question })}
					onAdd={() => show({ dialog: "questions" })}
					onEdit={() => show({ dialog: "edit" })}
					onDelete={() => show({ dialog: "delete" })}
				/>
				<p className="max-w-[80ch] text-sm text-pretty text-muted-foreground">
					{m.persona_questions_count_everywhere({ tag: PERSONA_TAG })}
				</p>
			</>
		);
	}

	return (
		<PageHeader
			title={m.personas()}
			subtitle={m.personas_subtitle()}
			actions={
				selected && (
					<Button disabled={personas.length >= MAX_PERSONAS} onClick={() => show({ dialog: "new" })}>
						{m.new_persona()}
					</Button>
				)
			}
		>
			<div className="space-y-5">
				<p role="status" className="text-sm text-positive empty:hidden">
					{saved}
				</p>
				{body}
			</div>
			{open && (
				<PersonaDialogs
					open={open}
					selected={selected}
					choices={choices}
					onClose={() => setOpen(null)}
					onSaved={onSaved}
					onDeleted={setSaved}
				/>
			)}
		</PageHeader>
	);
}
