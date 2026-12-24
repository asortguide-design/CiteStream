import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { m } from "@/paraglide/messages";

export interface ListFilter<T> {
	key: string;
	label: string;
	matches: (row: T) => boolean;
}

const PAGE = 25;

/** A long list narrowed by one filter and a search, a page at a time. */
export function useList<T>(rows: T[], filters: ListFilter<T>[], textOf: (row: T) => string) {
	const [filterKey, setFilterKey] = useState<string | null>(null);
	const [search, setSearch] = useState("");
	const [shown, setShown] = useState(PAGE);
	const active = filters.find((filter) => filter.key === filterKey);
	const needle = search.trim().toLowerCase();
	const matching = rows.filter(
		(row) => (!active || active.matches(row)) && (!needle || textOf(row).toLowerCase().includes(needle)),
	);
	return {
		matching,
		visible: matching.slice(0, shown),
		filters: filters.map(({ key, label, matches }) => ({ key, label, count: rows.filter(matches).length })),
		active: active?.key ?? null,
		search,
		more: Math.min(PAGE, matching.length - shown),
		pick: (key: string | null) => {
			setFilterKey(key);
			setShown(PAGE);
		},
		type: (text: string) => {
			setSearch(text);
			setShown(PAGE);
		},
		showMore: () => setShown((count) => count + PAGE),
	};
}

export function ListTools({
	list,
	total,
	searchLabel,
}: {
	list: Pick<ReturnType<typeof useList>, "filters" | "active" | "search" | "pick" | "type">;
	total: number;
	searchLabel: string;
}) {
	const options = [{ key: null, label: m.filter_all(), count: total }, ...list.filters];
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3">
			<div className="flex flex-wrap gap-1.5">
				{options.map((option) => {
					const active = option.key === list.active;
					return (
						<Button
							key={option.key}
							size="sm"
							variant={active ? "secondary" : "outline"}
							aria-pressed={active}
							onClick={() => list.pick(option.key)}
						>
							{option.label}
							<span className={cn("tabular-nums", !active && "text-muted-foreground")}>{option.count}</span>
						</Button>
					);
				})}
			</div>
			<Input
				type="search"
				value={list.search}
				onChange={(event) => list.type(event.target.value)}
				placeholder={searchLabel}
				aria-label={searchLabel}
				className="h-8 w-full sm:w-56"
			/>
		</div>
	);
}

export function ShowMore({ list }: { list: Pick<ReturnType<typeof useList>, "more" | "showMore"> }) {
	if (list.more <= 0) return null;
	return (
		<div className="border-t px-4 py-2">
			<Button variant="ghost" size="sm" onClick={list.showMore}>
				{m.show_count_more({ count: list.more })}
			</Button>
		</div>
	);
}
