import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { useId, useState } from "react";
import { m } from "@/paraglide/messages";
import type { PersonaChoice } from "@/server/personas";

export function QuestionPicker({
	choices,
	selected,
	onChange,
	max,
}: {
	choices: PersonaChoice[];
	selected: string[];
	onChange: (ids: string[]) => void;
	max: number;
}) {
	const [search, setSearch] = useState("");
	const idPrefix = useId();
	const term = search.trim().toLowerCase();
	const shown = choices.filter((choice) => `${choice.value} ${choice.tags.join(" ")}`.toLowerCase().includes(term));
	const toggle = (id: string) =>
		onChange(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id]);

	return (
		<fieldset className="min-w-0">
			<legend className="mb-1.5 flex w-full items-baseline justify-between gap-2 text-sm font-medium">
				{m.questions_to_ask_as_them()}
				<span className="text-xs font-normal text-muted-foreground tabular-nums">
					{m.picked_of_max({ count: selected.length, max })}
				</span>
			</legend>
			<div className="overflow-hidden rounded-md border border-input">
				<Input
					type="search"
					value={search}
					onChange={(event) => setSearch(event.target.value)}
					placeholder={m.search_questions_or_tags()}
					aria-label={m.search_questions_or_tags()}
					className="rounded-none border-0 border-b shadow-none focus-visible:ring-0"
				/>
				<div className="max-h-48 overflow-y-auto py-1">
					{shown.length === 0 && (
						<p className="px-3 py-2 text-sm text-muted-foreground">
							{choices.length === 0 ? m.no_questions_left_to_add() : m.no_question_matches_search()}
						</p>
					)}
					{shown.map((choice) => {
						const id = `${idPrefix}-${choice.id}`;
						const checked = selected.includes(choice.id);
						return (
							<label
								key={choice.id}
								htmlFor={id}
								className="flex cursor-pointer items-start gap-2.5 px-3 py-1.5 text-sm hover:bg-muted has-data-disabled:cursor-not-allowed has-data-disabled:text-muted-foreground"
							>
								<Checkbox
									id={id}
									className="mt-0.5"
									checked={checked}
									disabled={!checked && selected.length >= max}
									onCheckedChange={() => toggle(choice.id)}
								/>
								<span className="min-w-0 text-pretty">{choice.value}</span>
							</label>
						);
					})}
				</div>
			</div>
		</fieldset>
	);
}
