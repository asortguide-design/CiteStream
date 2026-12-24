import { IconCheck, IconCircleDashed } from "@tabler/icons-react";
import { Section } from "@/components/kit";
import type { Check, CheckId } from "@/lib/content-text";
import { m } from "@/paraglide/messages";

const CHECK_TEXT: Record<CheckId, { label: () => string; help: () => string }> = {
	"answers-first": { label: m.check_answers_first, help: m.check_answers_first_help },
	headings: { label: m.check_headings, help: m.check_headings_help },
	source: { label: m.check_source, help: m.check_source_help },
	table: { label: m.check_table, help: m.check_table_help },
	gaps: { label: m.check_gaps, help: m.check_gaps_help },
};

export function Readiness({ checks }: { checks: Check[] }) {
	const passed = checks.filter((check) => check.passed).length;
	return (
		<Section
			title={m.ready_to_publish()}
			actions={
				<span className="text-sm text-muted-foreground tabular-nums">
					{m.checks_passed({ passed, total: checks.length })}
				</span>
			}
		>
			<ul className="grid gap-3">
				{checks.map(({ id, passed: done }) => (
					<li key={id} className="flex gap-2 text-sm">
						{done ? (
							<IconCheck className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
						) : (
							<IconCircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
						)}
						<span className="min-w-0">
							<span className="sr-only">{done ? m.check_passed() : m.check_missing()} </span>
							<span className={done ? "text-muted-foreground" : "font-medium"}>{CHECK_TEXT[id].label()}</span>
							{!done && (
								<span className="mt-0.5 block text-xs text-pretty text-muted-foreground">{CHECK_TEXT[id].help()}</span>
							)}
						</span>
					</li>
				))}
			</ul>
		</Section>
	);
}
