import { getModelMeta } from "@workspace/config/models";
import { ModelIcon } from "@workspace/ui/brand/model-icon";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@workspace/ui/components/dialog";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useState } from "react";
import { LoadFailed } from "@/components/kit";
import { ResponseMarkdown } from "@/components/response-markdown";
import { Segmented } from "@/components/segmented";
import { formatDay } from "@/components/trust/format";
import { useBrand } from "@/hooks/use-brands";
import { usePersonaAnswers } from "@/hooks/use-personas";
import { getModelDisplayName } from "@/lib/utils";
import { m } from "@/paraglide/messages";
import type { PersonaQuestion } from "@/server/personas";

function Answer({
	title,
	asked,
	answer,
	highlight,
}: {
	title: string;
	asked: string;
	answer: { text: string; answeredAt: string } | null;
	highlight?: string;
}) {
	return (
		<section className="min-w-0 px-4 py-3">
			<h3 className="text-sm font-medium">{title}</h3>
			<p className="mt-0.5 text-sm text-pretty text-muted-foreground">{asked}</p>
			<div className="mt-3 border-t pt-3">
				{answer ? (
					<>
						<ResponseMarkdown highlight={highlight}>{answer.text}</ResponseMarkdown>
						<p className="mt-3 text-xs text-muted-foreground">
							{m.answered_on({ date: formatDay(answer.answeredAt) })}
						</p>
					</>
				) : (
					<p className="text-sm text-muted-foreground">{m.no_answer_from_assistant()}</p>
				)}
			</div>
		</section>
	);
}

export function AnswersDialog({
	persona,
	question,
	onClose,
}: {
	persona: { id: string; name: string };
	question: PersonaQuestion;
	onClose: () => void;
}) {
	const { data: answers, isError, refetch } = usePersonaAnswers(persona.id, question.sourcePromptId);
	const { data: brand } = useBrand();
	const [chosen, setChosen] = useState<string | null>(null);
	const current =
		answers?.find((row) => row.model === chosen) ?? answers?.find((row) => row.plain && row.asPersona) ?? answers?.[0];

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-3 sm:max-w-5xl">
				<DialogHeader>
					<DialogTitle>{m.compare_answers()}</DialogTitle>
					<DialogDescription>{m.compare_answers_detail()}</DialogDescription>
				</DialogHeader>
				{isError && <LoadFailed onRetry={() => refetch()} />}
				{!answers && !isError && <Skeleton className="h-80" aria-busy="true" />}
				{answers?.length === 0 && <p className="py-6 text-sm text-muted-foreground">{m.no_answers_to_compare_yet()}</p>}
				{answers && current && (
					<>
						<Segmented
							label={m.assistant()}
							value={current.model}
							onChange={setChosen}
							className="w-fit min-w-0 shrink-0"
							segments={answers.map(({ model }) => ({
								value: model,
								label: (
									<span className="inline-flex items-center gap-1.5">
										<ModelIcon iconId={getModelMeta(model).iconId} className="size-3.5" />
										{getModelDisplayName(model)}
									</span>
								),
							}))}
						/>
						<div className="grid min-h-0 overflow-y-auto rounded-md border max-md:divide-y md:grid-cols-2 md:divide-x">
							<Answer
								title={persona.name}
								asked={question.wording}
								answer={current.asPersona}
								highlight={brand?.name}
							/>
							<Answer
								title={m.plain_question()}
								asked={question.question}
								answer={current.plain}
								highlight={brand?.name}
							/>
						</div>
					</>
				)}
			</DialogContent>
		</Dialog>
	);
}
