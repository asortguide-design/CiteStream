import type { ReportLook } from "@workspace/lib/agency/look";
import { cn } from "@workspace/ui/lib/utils";

/** The agency's logo, or its name when it has none. Most logos spell the name, so the two never stand together. */
export function AgencyMark({ look, className }: { look: ReportLook; className?: string }) {
	return (
		<div className={cn("flex min-w-0 items-center", className)}>
			{look.logo ? (
				<img src={look.logo} alt={look.name} className="h-9 w-auto max-w-44 object-contain object-left" />
			) : (
				<span className="truncate text-lg font-bold tracking-tight">{look.name}</span>
			)}
		</div>
	);
}
