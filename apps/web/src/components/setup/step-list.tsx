import { IconCheck } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { m } from "@/paraglide/messages";

export const SETUP_STEPS = {
	website: m.website,
	brand: m.brand,
	competitors: m.competitors,
	questions: m.questions,
	assistants: m.assistants,
} as const;

export type SetupStep = keyof typeof SETUP_STEPS;

/** Where a plan limits assistants they're picked before the brand exists, because its first answers are paid for right away. */
export function setupSteps(picksAssistants: boolean): SetupStep[] {
	return picksAssistants
		? ["website", "assistants", "brand", "competitors", "questions"]
		: ["website", "brand", "competitors", "questions", "assistants"];
}

export function StepList({
	steps,
	current,
	canOpen,
	onOpen,
}: {
	steps: SetupStep[];
	current: SetupStep;
	/** Steps the reader may jump to. */
	canOpen?: (step: SetupStep) => boolean;
	onOpen?: (step: SetupStep) => void;
}) {
	const at = steps.indexOf(current);
	return (
		<nav aria-label={m.setup_steps()}>
			<p className="mb-2 text-sm text-muted-foreground">
				{m.step_of_total({ step: at + 1, total: steps.length })}
				<span className="font-semibold text-foreground sm:hidden" aria-hidden="true">
					{" "}
					{SETUP_STEPS[current]()}
				</span>
			</p>
			<ol className="grid auto-cols-fr grid-flow-col gap-1.5">
				{steps.map((step, index) => {
					const done = index < at;
					const label = (
						<>
							<span
								className={cn("h-1 w-full rounded-full", index <= at ? "bg-primary" : "bg-border")}
								aria-hidden="true"
							/>
							<span
								className={cn(
									"flex min-w-0 items-center gap-1 text-xs max-sm:sr-only",
									index === at ? "font-semibold" : "text-muted-foreground",
								)}
							>
								{done && <IconCheck className="size-3.5 shrink-0 text-primary" aria-label={m.done()} />}
								<span className="truncate">{SETUP_STEPS[step]()}</span>
							</span>
						</>
					);
					const layout = "flex w-full flex-col gap-1.5 text-left";
					return (
						<li key={step} className="min-w-0" aria-current={index === at ? "step" : undefined}>
							{onOpen && index !== at && canOpen?.(step) ? (
								<button type="button" className={cn(layout, "rounded-sm hover:underline")} onClick={() => onOpen(step)}>
									{label}
								</button>
							) : (
								<div className={layout}>{label}</div>
							)}
						</li>
					);
				})}
			</ol>
		</nav>
	);
}
