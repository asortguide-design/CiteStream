import { cn } from "@workspace/ui/lib/utils";
import { Marked } from "@/components/kit";
import { OTHERS_COLOR } from "@/lib/company-colors";
import { formatPercent } from "@/lib/utils";
import { m } from "@/paraglide/messages";
import type { ShareOfVoiceEntry } from "@/server/analysis";

interface Slice {
	name: string;
	mentions: number;
	color: string;
	isBrand: boolean;
}

/** The brand, its most mentioned rivals, and everyone else as one last slice. */
function shareSlices(entries: ShareOfVoiceEntry[], colors: Map<string, string>, rivals: number): Slice[] {
	const mentioned = entries.filter((entry) => entry.mentions > 0);
	const kept = new Set(mentioned.filter((entry) => !entry.isBrand).slice(0, rivals));
	const slices = mentioned
		.filter((entry) => entry.isBrand || kept.has(entry))
		.sort((a, b) => Number(b.isBrand) - Number(a.isBrand))
		.map(({ name, mentions, isBrand }) => ({ name, mentions, isBrand, color: colors.get(name) ?? OTHERS_COLOR }));
	const rest = mentioned
		.filter((entry) => !entry.isBrand && !kept.has(entry))
		.reduce((sum, entry) => sum + entry.mentions, 0);
	return rest > 0
		? [...slices, { name: m.everyone_else(), mentions: rest, isBrand: false, color: OTHERS_COLOR }]
		: slices;
}

/** Every mention as one bar, split between the companies that got it. */
export function ShareBar({
	entries,
	colors,
	rivals = 4,
}: {
	entries: ShareOfVoiceEntry[];
	/** Shared with the trend and the leaderboard, so a company is one colour on the page. */
	colors: Map<string, string>;
	rivals?: number;
}) {
	const slices = shareSlices(entries, colors, rivals);
	const total = slices.reduce((sum, slice) => sum + slice.mentions, 0);
	if (total === 0) return null;
	return (
		<div className="space-y-3">
			<div className="flex h-7 gap-0.5" aria-hidden="true">
				{slices.map((slice) => (
					<div
						key={slice.name}
						title={`${slice.name}: ${formatPercent(slice.mentions, total)}`}
						className={cn(
							"min-w-1 basis-0 first:rounded-l last:rounded-r",
							slice.isBrand && "border-y-[5px] border-marker",
						)}
						style={{ flexGrow: slice.mentions, backgroundColor: slice.color }}
					/>
				))}
			</div>
			<ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
				{slices.map((slice) => (
					<li key={slice.name} className="flex items-center gap-1.5">
						<span className="size-2.5 rounded-[3px]" style={{ backgroundColor: slice.color }} />
						{slice.isBrand ? <Marked className="font-semibold">{slice.name}</Marked> : slice.name}
						<span className="text-muted-foreground">{formatPercent(slice.mentions, total)}</span>
					</li>
				))}
			</ul>
		</div>
	);
}
