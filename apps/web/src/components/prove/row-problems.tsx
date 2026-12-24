import { m } from "@/paraglide/messages";

const SHOWN = 8;

export interface RowProblem {
	line: number;
	text: string;
}

export function RowProblems({ problems }: { problems: RowProblem[] }) {
	if (problems.length === 0) return null;
	return (
		<div className="rounded-md bg-caution-soft px-3 py-2 text-sm">
			<p className="font-medium text-caution">{m.count_rows_cant_be_used({ count: problems.length })}</p>
			<ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
				{problems.slice(0, SHOWN).map((problem) => (
					<li key={problem.line} className="break-words">
						{m.line_problem({ line: problem.line, problem: problem.text })}
					</li>
				))}
				{problems.length > SHOWN && <li>{m.and_count_more_rows({ count: problems.length - SHOWN })}</li>}
			</ul>
		</div>
	);
}
