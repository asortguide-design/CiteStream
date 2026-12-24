import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";

export interface Segment<T extends string> {
	value: T;
	label: ReactNode;
	count?: number;
}

/** Picks one view of what's below it. */
export function Segmented<T extends string>({
	label,
	segments,
	value,
	onChange,
	className,
}: {
	label: string;
	segments: readonly Segment<T>[];
	value: T;
	onChange: (value: T) => void;
	className?: string;
}) {
	return (
		// A group of toggles rather than a tablist: nothing here owns a tab panel.
		<fieldset
			aria-label={label}
			className={cn(
				// Bounded by the screen, not the parent: a section header lets its actions grow past a phone.
				"flex min-w-0 max-w-[calc(100vw-4rem)] overflow-x-auto rounded-md border bg-card p-0.5 text-sm",
				className,
			)}
		>
			{segments.map((segment) => (
				<button
					key={segment.value}
					type="button"
					aria-pressed={segment.value === value}
					onClick={() => onChange(segment.value)}
					className={cn(
						"flex-1 rounded px-2.5 py-1 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
						segment.value === value
							? "bg-secondary font-medium text-foreground"
							: "text-muted-foreground hover:text-foreground",
					)}
				>
					{segment.label}
					{segment.count !== undefined && (
						<span className="ml-1.5 text-xs tabular-nums text-muted-foreground">{segment.count}</span>
					)}
				</button>
			))}
		</fieldset>
	);
}
