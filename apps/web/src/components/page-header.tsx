import { IconInfoCircle } from "@tabler/icons-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import type { ReactNode } from "react";
import { m } from "@/paraglide/messages";

interface PageHeaderProps {
	title: string;
	subtitle: string;
	infoContent?: ReactNode;
	/** The page's own buttons, beside the title. */
	actions?: ReactNode;
	children?: ReactNode;
}

/** Title + subtitle block. No filter state, no data fetching — callers
 *  compose the filter section and content as children. */
export function PageHeader({ title, subtitle, infoContent, actions, children }: PageHeaderProps) {
	return (
		<div>
			<div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
				<div className="min-w-0">
					<h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
						{title}
						{infoContent && (
							<Tooltip>
								<TooltipTrigger
									aria-label={m.about_title({ title })}
									className="cursor-help rounded-sm text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
								>
									<IconInfoCircle className="size-4" />
								</TooltipTrigger>
								<TooltipContent className="max-w-xs text-sm font-normal">{infoContent}</TooltipContent>
							</Tooltip>
						)}
					</h1>
					<p className="mt-0.5 max-w-[75ch] text-pretty text-muted-foreground">{subtitle}</p>
				</div>
				{actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
			</div>
			{children}
		</div>
	);
}

/** Wrapper for the filter bar + visibility bar sitting under the page title. */
export function FilterSection({ children }: { children: ReactNode }) {
	return <div className="pb-4">{children}</div>;
}
