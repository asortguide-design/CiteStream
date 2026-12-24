import { Button } from "@workspace/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { cn } from "@workspace/ui/lib/utils";
import { BrandPromptLink } from "@/components/brand-prompt-link";
import { Marked, Pill, Section } from "@/components/kit";
import { formatChange, formatNumber, formatShare } from "@/components/trust/format";
import { MIN_ANSWERS_TO_COMPARE, type Standing, visibilityGap } from "@/lib/personas";
import { m } from "@/paraglide/messages";
import type { PersonaQuestion, PersonaView } from "@/server/personas";

/** Under this, answers vary by as much on their own. */
const CLOSE_POINTS = 5;

const enough = (standing: Standing) => standing.answers >= MIN_ANSWERS_TO_COMPARE;

function Share({ standing, marked }: { standing: Standing; marked?: boolean }) {
	if (!enough(standing) || standing.visibility === null) {
		return <span className="text-xs text-muted-foreground">{m.count_answers_so_far({ count: standing.answers })}</span>;
	}
	const share = formatShare(standing.visibility);
	return marked ? <Marked>{share}</Marked> : share;
}

function Difference({ asPersona, plain }: { asPersona: Standing; plain: Standing }) {
	const gap = visibilityGap(asPersona, plain);
	if (gap === null) return <span className="text-xs text-muted-foreground">{m.too_few_answers()}</span>;
	if (Math.abs(gap) < CLOSE_POINTS) return <span className="text-muted-foreground">{m.about_the_same()}</span>;
	return (
		<span className={cn("font-medium", gap > 0 ? "text-positive" : "text-negative")}>
			{m.points_difference({ points: formatChange(gap) })}
		</span>
	);
}

function Leader({ standing }: { standing: Standing }) {
	if (!enough(standing) || !standing.leader) return <span className="text-muted-foreground">-</span>;
	return (
		<>
			{standing.leader.name}{" "}
			<span className="text-muted-foreground tabular-nums">{formatShare(standing.leader.visibility)}</span>
		</>
	);
}

export function PersonaComparison({
	personas,
	selectedId,
	onSelect,
}: {
	personas: PersonaView[];
	selectedId: string;
	onSelect: (id: string) => void;
}) {
	return (
		<Section title={m.how_each_persona_sees_you()} description={m.how_each_persona_sees_you_detail()} flush>
			<Table className="border-t">
				<TableHeader>
					<TableRow>
						<TableHead className="pl-4">{m.persona()}</TableHead>
						<TableHead className="text-right">{m.named_when_they_ask()}</TableHead>
						<TableHead className="text-right">{m.plain_question()}</TableHead>
						<TableHead className="text-right">{m.difference()}</TableHead>
						<TableHead className="text-right">{m.position()}</TableHead>
						<TableHead className="pr-4">{m.leading_rival()}</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{personas.map((persona) => {
						const selected = persona.id === selectedId;
						const { asPersona, plain, questions } = persona;
						return (
							<TableRow key={persona.id} className={cn(selected && "bg-secondary/70 hover:bg-secondary/70")}>
								<TableCell className="max-w-72 min-w-44 pl-4 whitespace-normal">
									<button
										type="button"
										aria-pressed={selected}
										onClick={() => onSelect(persona.id)}
										className="rounded-sm text-left font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
									>
										{persona.name}
									</button>
									<span className="block text-xs text-muted-foreground">
										{m.count_questions_tracked({ count: questions.length })}
									</span>
								</TableCell>
								<TableCell className="text-right tabular-nums">
									<Share standing={asPersona} marked />
								</TableCell>
								<TableCell className="text-right tabular-nums">
									<Share standing={plain} />
								</TableCell>
								<TableCell className="text-right tabular-nums">
									<Difference asPersona={asPersona} plain={plain} />
								</TableCell>
								<TableCell className="text-right tabular-nums">
									{enough(asPersona) && asPersona.position !== null ? formatNumber(asPersona.position) : "-"}
								</TableCell>
								<TableCell className="pr-4">
									<Leader standing={asPersona} />
								</TableCell>
							</TableRow>
						);
					})}
				</TableBody>
			</Table>
		</Section>
	);
}

export function PersonaQuestions({
	persona,
	onCompare,
	onAdd,
	onEdit,
	onDelete,
}: {
	persona: PersonaView;
	onCompare: (question: PersonaQuestion) => void;
	onAdd: () => void;
	onEdit: () => void;
	onDelete: () => void;
}) {
	return (
		<Section
			title={persona.name}
			description={m.persona_summary({ role: persona.role, priorities: persona.priorities.join(", ") })}
			actions={
				<div className="flex flex-wrap gap-2">
					<Button size="sm" variant="outline" onClick={onAdd}>
						{m.add_questions()}
					</Button>
					<Button size="sm" variant="ghost" onClick={onEdit}>
						{m.edit()}
					</Button>
					<Button size="sm" variant="ghost" onClick={onDelete}>
						{m.delete()}
					</Button>
				</div>
			}
			flush
		>
			{persona.questions.length === 0 ? (
				<p className="border-t px-4 py-6 text-sm text-muted-foreground">{m.persona_has_no_questions()}</p>
			) : (
				<Table className="border-t">
					<TableHeader>
						<TableRow>
							<TableHead className="pl-4">{m.question()}</TableHead>
							<TableHead className="text-right">{m.as_them()}</TableHead>
							<TableHead className="text-right">{m.plain_question()}</TableHead>
							<TableHead className="text-right">{m.difference()}</TableHead>
							<TableHead className="pr-4">
								<span className="sr-only">{m.answers()}</span>
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{persona.questions.map((question) => (
							<TableRow key={question.promptId} className="align-top">
								<TableCell className="min-w-64 py-3 pl-4 whitespace-normal">
									<BrandPromptLink promptId={question.promptId} className="text-pretty hover:underline">
										{question.wording}
									</BrandPromptLink>{" "}
									{!question.enabled && <Pill>{m.paused()}</Pill>}
									<span className="mt-0.5 block text-xs text-pretty text-muted-foreground">
										{m.from_the_question({ question: question.question })}
									</span>
								</TableCell>
								<TableCell className="py-3 text-right tabular-nums">
									<Share standing={question.asPersona} marked />
								</TableCell>
								<TableCell className="py-3 text-right tabular-nums">
									<Share standing={question.plain} />
								</TableCell>
								<TableCell className="py-3 text-right tabular-nums">
									<Difference asPersona={question.asPersona} plain={question.plain} />
								</TableCell>
								<TableCell className="py-2 pr-4 text-right">
									<Button
										size="sm"
										variant="outline"
										aria-label={m.compare_answers_to({ question: question.question })}
										onClick={() => onCompare(question)}
									>
										{m.compare_answers()}
									</Button>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
		</Section>
	);
}
