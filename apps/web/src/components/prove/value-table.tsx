import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import {
	Table,
	TableBody,
	TableCell,
	TableFooter,
	TableHead,
	TableHeader,
	TableRow,
} from "@workspace/ui/components/table";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { BrandPromptLink } from "@/components/brand-prompt-link";
import { Pill, Section } from "@/components/kit";
import { usePromptValueWrites } from "@/hooks/use-prompt-value";
import { formatMoney } from "@/lib/money";
import { parseSearches, parseVisitValue, type ValuedRow, type ValueTotals } from "@/lib/prompt-value";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

interface Draft {
	searches: string;
	value: string;
}

const draftOf = (row: ValuedRow): Draft => ({
	searches: row.inputs?.monthlySearches.toLocaleString(getLocale()) ?? "",
	value: row.inputs ? String(row.inputs.valuePerVisit) : "",
});

type Plan =
	| { kind: "none" }
	| { kind: "clear" }
	| { kind: "save"; searches: number; value: number }
	| { kind: "wait"; hint: string };

function planFor(row: ValuedRow, draft: Draft): Plan {
	const searches = draft.searches.trim();
	const value = draft.value.trim();
	if (!searches && !value) return row.inputs ? { kind: "clear" } : { kind: "none" };
	const parsedSearches = parseSearches(searches);
	const parsedValue = parseVisitValue(value);
	if (searches && parsedSearches === null) return { kind: "wait", hint: m.searches_must_be_whole() };
	if (value && parsedValue === null) return { kind: "wait", hint: m.value_must_be_amount() };
	if (parsedSearches === null || parsedValue === null) return { kind: "wait", hint: m.fill_in_both() };
	const same = row.inputs?.monthlySearches === parsedSearches && row.inputs.valuePerVisit === parsedValue;
	return same ? { kind: "none" } : { kind: "save", searches: parsedSearches, value: parsedValue };
}

/** Saves when focus leaves the row, so moving between its two fields never saves a half-typed pair. */
function useRowEditor(row: ValuedRow) {
	const [draft, setDraft] = useState(() => draftOf(row));
	const [note, setNote] = useState<{ tone: "saved" | "problem"; text: string } | null>(null);
	const editing = useRef(false);
	const { save, clear } = usePromptValueWrites();
	const writeError = useWriteErrorMessage();

	useEffect(() => {
		if (!editing.current) setDraft(draftOf(row));
	}, [row]);

	const commit = () => {
		const plan = planFor(row, draft);
		if (plan.kind === "none") return setNote(null);
		if (plan.kind === "wait") return setNote({ tone: "problem", text: plan.hint });
		const outcome = {
			onSuccess: () => setNote({ tone: "saved", text: m.saved_short() }),
			onError: (error: Error) => setNote({ tone: "problem", text: writeError(error, m.that_didnt_work()) }),
		};
		if (plan.kind === "clear") return clear.mutate(row.promptId, outcome);
		return save.mutate(
			[{ promptId: row.promptId, monthlySearches: plan.searches, valuePerVisit: plan.value }],
			outcome,
		);
	};

	return {
		draft,
		note,
		change: (change: Partial<Draft>) => {
			setNote(null);
			setDraft((current) => ({ ...current, ...change }));
		},
		rowProps: {
			onFocus: () => {
				editing.current = true;
			},
			onBlur: (e: React.FocusEvent<HTMLElement>) => {
				if (e.currentTarget.contains(e.relatedTarget)) return;
				editing.current = false;
				commit();
			},
		},
		onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
			if (e.key === "Enter") commit();
			if (e.key === "Escape") {
				setDraft(draftOf(row));
				setNote(null);
			}
		},
	};
}

function ValueTableRow({ row, currency }: { row: ValuedRow; currency: string }) {
	const { draft, note, change, rowProps, onKeyDown } = useRowEditor(row);
	const invalid = note?.tone === "problem";
	return (
		<TableRow {...rowProps}>
			<TableCell className="min-w-56 pl-4 whitespace-normal">
				<BrandPromptLink promptId={row.promptId} className="font-medium hover:underline">
					{row.question}
				</BrandPromptLink>
				<span className="mt-1 flex flex-wrap items-center gap-2 empty:hidden">
					{row.inputs?.source === "estimate" && <Pill>{m.ai_estimate()}</Pill>}
					{note && (
						<span role="status" className={invalid ? "text-xs text-negative" : "text-xs text-positive"}>
							{note.text}
						</span>
					)}
				</span>
			</TableCell>
			<TableCell>
				<Input
					aria-label={m.monthly_searches_for({ question: row.question })}
					aria-invalid={invalid || undefined}
					inputMode="numeric"
					placeholder={m.not_set()}
					className="h-8 w-28 text-right tabular-nums"
					value={draft.searches}
					onChange={(e) => change({ searches: e.target.value })}
					onKeyDown={onKeyDown}
				/>
			</TableCell>
			<TableCell>
				<Input
					aria-label={m.value_per_visit_for({ question: row.question })}
					aria-invalid={invalid || undefined}
					inputMode="decimal"
					placeholder={m.not_set()}
					className="h-8 w-24 text-right tabular-nums"
					value={draft.value}
					onChange={(e) => change({ value: e.target.value })}
					onKeyDown={onKeyDown}
				/>
			</TableCell>
			<TableCell className="text-right tabular-nums">
				{row.mentionRate === null ? (
					<span className="text-muted-foreground">{m.no_answers()}</span>
				) : (
					`${Math.round(row.mentionRate * 100)}%`
				)}
			</TableCell>
			{row.worth ? (
				<>
					<TableCell className="text-right tabular-nums">
						{formatMoney(row.worth.worth, currency, { whole: true })}
					</TableCell>
					<TableCell className="pr-4 text-right font-medium tabular-nums">
						{formatMoney(row.worth.missed, currency, { whole: true })}
					</TableCell>
				</>
			) : (
				<TableCell colSpan={2} className="pr-4 text-right text-muted-foreground">
					{m.not_valued()}
				</TableCell>
			)}
		</TableRow>
	);
}

/** Holds the order it opened with, so a row doesn't jump away from under the person editing it. */
function useSteadyOrder(rows: ValuedRow[]) {
	const [order, setOrder] = useState(() => rows.map((row) => row.promptId));
	const place = new Map(order.map((id, index) => [id, index]));
	const steady = [...rows].sort((a, b) => (place.get(a.promptId) ?? 1e9) - (place.get(b.promptId) ?? 1e9));
	return {
		steady,
		outOfOrder: steady.some((row, index) => row.promptId !== rows[index].promptId),
		resort: () => setOrder(rows.map((row) => row.promptId)),
	};
}

export function ValueTable({ rows, totals, currency }: { rows: ValuedRow[]; totals: ValueTotals; currency: string }) {
	const { steady, outOfOrder, resort } = useSteadyOrder(rows);
	return (
		<Section
			title={m.value_by_question()}
			description={m.value_by_question_note()}
			flush
			actions={
				outOfOrder && (
					<Button variant="outline" size="sm" onClick={resort}>
						{m.sort_again()}
					</Button>
				)
			}
		>
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead className="pl-4">{m.question()}</TableHead>
						<TableHead className="text-right">{m.monthly_searches()}</TableHead>
						<TableHead className="text-right">{m.value_per_visit()}</TableHead>
						<TableHead className="text-right">{m.mention_rate()}</TableHead>
						<TableHead className="text-right">{m.worth_now()}</TableHead>
						<TableHead className="pr-4 text-right">{m.still_on_the_table()}</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{steady.map((row) => (
						<ValueTableRow key={row.promptId} row={row} currency={currency} />
					))}
				</TableBody>
				{totals.valued > 0 && (
					<TableFooter>
						<TableRow>
							<TableCell colSpan={4} className="pl-4 whitespace-normal">
								{m.total_of_valued({ count: totals.valued })}
								{totals.notValued > 0 && (
									<span className="font-normal text-muted-foreground">
										{" "}
										{m.questions_not_valued({ count: totals.notValued })}
									</span>
								)}
							</TableCell>
							<TableCell className="text-right tabular-nums">
								{formatMoney(totals.worth, currency, { whole: true })}
							</TableCell>
							<TableCell className="pr-4 text-right tabular-nums">
								{formatMoney(totals.missed, currency, { whole: true })}
							</TableCell>
						</TableRow>
					</TableFooter>
				)}
			</Table>
		</Section>
	);
}
