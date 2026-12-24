import { IconChevronRight } from "@tabler/icons-react";
import type { ReactNode } from "react";

/** A ruled row that opens in place. */
export function Disclosure({ summary, children }: { summary: ReactNode; children: ReactNode }) {
	return (
		<details className="group">
			<summary className="flex cursor-pointer list-none items-start gap-2.5 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
				<IconChevronRight
					className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none"
					aria-hidden="true"
				/>
				{summary}
			</summary>
			<div className="pr-4 pb-4 pl-10.5">{children}</div>
		</details>
	);
}
