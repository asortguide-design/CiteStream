import { useQuery } from "@tanstack/react-query";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useMemo, useState } from "react";
import { useBrandId } from "@/hooks/use-brand-id";
import { promptNamesQuery } from "@/hooks/use-prompts-summary";
import { m } from "@/paraglide/messages";

export function usePromptNames(withCities = true) {
	const { data } = useQuery(promptNamesQuery(useBrandId()));
	return useMemo(
		() =>
			data && new Map(data.filter((prompt) => withCities || !prompt.city).map((prompt) => [prompt.id, prompt.value])),
		[data, withCities],
	);
}

/** Tracked questions as a searchable checklist; the ones already picked come first. */
export function PromptPicker({
	label,
	help,
	selected,
	onChange,
	max,
	withCities,
}: {
	label: string;
	help?: string;
	selected: string[];
	onChange: (ids: string[]) => void;
	max?: number;
	/** False leaves out questions that are already one city's version of another. */
	withCities?: boolean;
}) {
	const names = usePromptNames(withCities);
	const [search, setSearch] = useState("");
	const [pinned] = useState(() => new Set(selected));

	const term = search.trim().toLowerCase();
	const shown = [...(names ?? [])]
		.filter(([, value]) => value.toLowerCase().includes(term))
		.sort(([a], [b]) => Number(pinned.has(b)) - Number(pinned.has(a)));
	const full = max !== undefined && selected.length >= max;
	const toggle = (id: string) =>
		onChange(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id]);

	return (
		<fieldset className="min-w-0 space-y-1.5">
			<legend className="mb-1.5 flex w-full items-baseline justify-between gap-2 text-sm leading-none font-medium">
				{label}
				<span className="text-xs font-normal text-muted-foreground tabular-nums">
					{max === undefined
						? m.count_questions_selected({ count: selected.length })
						: m.select_up_to_max({ count: selected.length, max })}
				</span>
			</legend>
			<div className="overflow-hidden rounded-md border border-input">
				<Input
					type="search"
					value={search}
					onChange={(event) => setSearch(event.target.value)}
					placeholder={m.filter_questions()}
					aria-label={m.filter_questions()}
					className="rounded-none border-0 border-b shadow-none focus-visible:ring-0"
				/>
				<div className="max-h-44 overflow-y-auto py-1">
					{!names && <Skeleton className="m-2 h-16" />}
					{names && shown.length === 0 && (
						<p className="px-3 py-2 text-sm text-muted-foreground">{m.no_questions_match()}</p>
					)}
					{shown.map(([id, value]) => {
						const checked = selected.includes(id);
						const disabled = full && !checked;
						return (
							<label
								key={id}
								htmlFor={`question-${id}`}
								className="flex cursor-pointer items-start gap-2.5 px-3 py-1.5 text-sm hover:bg-muted has-data-disabled:cursor-not-allowed has-data-disabled:text-muted-foreground"
							>
								<Checkbox
									id={`question-${id}`}
									className="mt-0.5"
									checked={checked}
									disabled={disabled}
									onCheckedChange={() => toggle(id)}
								/>
								<span className="min-w-0 text-pretty">{value}</span>
							</label>
						);
					})}
				</div>
			</div>
			{help && <p className="text-xs text-pretty text-muted-foreground">{help}</p>}
		</fieldset>
	);
}
