import { IconInfoCircle } from "@tabler/icons-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import type { ReactNode } from "react";
import { m } from "@/paraglide/messages";

/** A term's explanation, behind a button so the keyboard reaches it too. */
export function InfoTip({ title, children }: { title: string; children: ReactNode }) {
	return (
		<Tooltip>
			<TooltipTrigger
				aria-label={m.about_title({ title })}
				className="cursor-help rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
			>
				<IconInfoCircle className="size-4" stroke={1.75} />
			</TooltipTrigger>
			<TooltipContent className="max-w-72 space-y-1.5 text-sm font-normal">{children}</TooltipContent>
		</Tooltip>
	);
}

export function InfoTitle({ title, children }: { title: string; children: ReactNode }) {
	return (
		<span className="inline-flex items-center gap-1.5">
			{title}
			<InfoTip title={title}>{children}</InfoTip>
		</span>
	);
}
