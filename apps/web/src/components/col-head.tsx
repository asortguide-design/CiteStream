import { IconInfoCircle } from "@tabler/icons-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { m } from "@/paraglide/messages";

/** A table column header with an info tooltip. Render inside a TooltipProvider. */
export function ColHead({ label, tip, right }: { label: string; tip: string; right?: boolean }) {
	return (
		<span className={`inline-flex items-center gap-1 ${right ? "w-full justify-end" : ""}`}>
			{label}
			<Tooltip>
				<TooltipTrigger
					aria-label={m.about_title({ title: label })}
					className="cursor-help rounded-full text-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-ring"
				>
					<IconInfoCircle className="size-3.5" />
				</TooltipTrigger>
				<TooltipContent className="max-w-[240px] text-xs font-normal">{tip}</TooltipContent>
			</Tooltip>
		</span>
	);
}
