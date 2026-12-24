import { IconExternalLink, IconMinus, IconPlus } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { formatPeriodLabel, formatUrlForDisplay, UnderlineTabs } from "@/components/citations/shared";
import type { CitationData } from "@/components/citations/types";
import { InfoTitle } from "@/components/info-tip";
import { Section } from "@/components/kit";
import { m } from "@/paraglide/messages";

type WhatsChanged = NonNullable<CitationData["whatsChanged"]>;

type ChangeType = "new_pages" | "dropped_pages" | "new_domains" | "dropped_domains";

type Change =
	| ({ type: "new_pages" } & WhatsChanged["newUrls"][number])
	| ({ type: "dropped_pages" } & WhatsChanged["droppedUrls"][number])
	| ({ type: "new_domains" } & WhatsChanged["newDomains"][number])
	| ({ type: "dropped_domains" } & WhatsChanged["droppedDomains"][number]);

const CHANGE_TYPE_TABS: { key: ChangeType; label: string }[] = [
	{
		key: "new_pages",
		get label() {
			return m.new_pages();
		},
	},
	{
		key: "dropped_pages",
		get label() {
			return m.dropped_pages();
		},
	},
	{
		key: "new_domains",
		get label() {
			return m.new_domains();
		},
	},
	{
		key: "dropped_domains",
		get label() {
			return m.dropped_domains();
		},
	},
];

const NO_CHANGES: Record<ChangeType, () => string> = {
	new_pages: m.no_new_pages_in,
	dropped_pages: m.no_dropped_pages_in,
	new_domains: m.no_new_domains_in,
	dropped_domains: m.no_dropped_domains_in,
};

const CHANGE_ICONS: Record<ChangeType, ReactNode> = {
	new_pages: <IconPlus className="h-3.5 w-3.5 text-positive" />,
	new_domains: <IconPlus className="h-3.5 w-3.5 text-positive" />,
	dropped_pages: <IconMinus className="h-3.5 w-3.5 text-negative" />,
	dropped_domains: <IconMinus className="h-3.5 w-3.5 text-negative" />,
};

const MAX_VISIBLE_CHANGES = 6;

function describeChange(change: Change): { id: string; label: string; url: string; description: ReactNode } {
	switch (change.type) {
		case "new_pages":
			return {
				id: change.url,
				label: formatUrlForDisplay(change.url),
				url: change.url,
				description: m.citations_from_zero_across_prompts({
					count: change.count,
					promptCount: change.promptCount,
				}),
			};
		case "dropped_pages":
			return {
				id: change.url,
				label: formatUrlForDisplay(change.url),
				url: change.url,
				description: m.citations_change({
					previousCount: change.previousCount,
					currentCount: change.currentCount,
				}),
			};
		case "new_domains":
			return {
				id: change.domain,
				label: change.domain,
				url: `https://${change.domain}`,
				description: m.count_citations_in_current({ count: change.count }),
			};
		case "dropped_domains":
			return {
				id: change.domain,
				label: change.domain,
				url: `https://${change.domain}`,
				description: m.citations_last_period_none_now({
					previousCount: change.previousCount,
				}),
			};
	}
}

function ChangeRow({ icon, label, url, description }: { icon: ReactNode } & ReturnType<typeof describeChange>) {
	return (
		<a href={url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2.5 py-2 group">
			<div className="shrink-0 mt-0.5">{icon}</div>
			<div className="min-w-0 flex-1">
				<div className="flex items-center gap-1.5">
					<span className="text-sm font-medium truncate text-foreground group-hover:underline">{label}</span>
					<IconExternalLink className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
				</div>
				<p className="text-xs text-muted-foreground mt-0.5">{description}</p>
			</div>
		</a>
	);
}

export function RecentChangesCard({ whatsChanged, days }: { whatsChanged: WhatsChanged; days: number }) {
	const [changeTypeFilter, setChangeTypeFilter] = useState<ChangeType>("new_pages");

	const visibleChanges = useMemo((): Change[] => {
		const byType: Record<ChangeType, Change[]> = {
			new_pages: whatsChanged.newUrls.map((u) => ({ type: "new_pages", ...u })),
			dropped_pages: whatsChanged.droppedUrls.map((u) => ({ type: "dropped_pages", ...u })),
			new_domains: whatsChanged.newDomains.map((d) => ({ type: "new_domains", ...d })),
			dropped_domains: whatsChanged.droppedDomains.map((d) => ({ type: "dropped_domains", ...d })),
		};
		return byType[changeTypeFilter].slice(0, MAX_VISIBLE_CHANGES);
	}, [whatsChanged, changeTypeFilter]);

	return (
		<Section
			title={
				<InfoTitle title={m.recent_changes()}>
					{m.compares_periods({
						days: formatPeriodLabel(days),
						previousDays: formatPeriodLabel(days),
					})}
				</InfoTitle>
			}
			description={m.how_ai_citations_have({ days: formatPeriodLabel(days) })}
		>
			<UnderlineTabs
				tabs={CHANGE_TYPE_TABS}
				activeKey={changeTypeFilter}
				onSelect={(key) => setChangeTypeFilter(key)}
			/>
			<div className="divide-y divide-border">
				{visibleChanges.map((change) => {
					const described = describeChange(change);
					return <ChangeRow key={`${change.type}-${described.id}`} icon={CHANGE_ICONS[change.type]} {...described} />;
				})}
				{visibleChanges.length === 0 && (
					<p className="text-sm text-muted-foreground text-center py-4">{NO_CHANGES[changeTypeFilter]()}</p>
				)}
			</div>
		</Section>
	);
}
