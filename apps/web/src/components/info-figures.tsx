import { Skeleton } from "@workspace/ui/components/skeleton";
import type { ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import { Marked } from "@/components/kit";

export interface InfoFigure {
	label: string;
	info: ReactNode;
	/** Missing while it loads. */
	value?: string;
	/** Marks the brand's own headline number. */
	marked?: boolean;
}

/** Like the kit's figure row, for figures whose names need explaining. */
export function InfoFigures({ figures }: { figures: InfoFigure[] }) {
	return (
		<dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none">
			{figures.map(({ label, info, value, marked }) => (
				<div key={label} className="min-w-0 bg-card px-4 py-3 max-sm:last:odd:col-span-2">
					<dt className="flex items-start justify-between gap-2 text-sm text-muted-foreground">
						{label}
						<InfoTip title={label}>{info}</InfoTip>
					</dt>
					<dd className="mt-1 text-2xl font-semibold tracking-tight">
						{value === undefined ? <Skeleton className="h-8 w-20" /> : marked ? <Marked>{value}</Marked> : value}
					</dd>
				</div>
			))}
		</dl>
	);
}
