import { DEFAULT_CHART_COLORS } from "@workspace/config/constants";
import {
	CATEGORY_CONFIG,
	CITATION_CATEGORIES,
	CITATION_PAGE_TYPES,
	type CitationCategory,
	PAGE_TYPE_CONFIG,
} from "@workspace/lib/citations/domain-categories";
import { Pill } from "@/components/kit";
import { OTHERS_COLOR } from "@/lib/company-colors";
import { m } from "@/paraglide/messages";

export const getCategoryLabel = (category: string) => CATEGORY_CONFIG[category as CitationCategory]?.label ?? category;

export const formatUrlForDisplay = (url: string) => {
	let displayUrl = url.replace(/^https?:\/\//, "");
	displayUrl = displayUrl.replace(/^www\./, "");
	displayUrl = displayUrl.replace(/#:~:text=[^&]*/, "");
	if (displayUrl.endsWith("#")) displayUrl = displayUrl.slice(0, -1);
	const maxLength = 80;
	if (displayUrl.length > maxLength) {
		displayUrl = `${displayUrl.substring(0, maxLength)}...`;
	}
	return displayUrl;
};

export function formatPeriodLabel(days: number): string {
	if (days === 1) return m.twenty_four_hours();
	if (days === 7) return "week";
	if (days === 14) return m.two_weeks();
	if (days === 30) return "month";
	if (days === 60) return m.two_months();
	if (days === 90) return m.three_months();
	return m.days_count({ days });
}

export const extractFilenameFromUrl = (url: string) => {
	try {
		const urlObj = new URL(url);
		const segments = urlObj.pathname.split("/").filter(Boolean);
		if (segments.length === 0) return urlObj.hostname.replace(/^www\./, "");
		return segments[segments.length - 1];
	} catch {
		return url;
	}
};

/** Categories and page types take the chart palette in a fixed order, so each keeps its colour whatever is on screen. */
function paletteMeta<K extends string>(keys: readonly K[], labelOf: (key: K) => string) {
	const named = keys.filter((key) => key !== "other");
	return Object.fromEntries(
		keys.map((key) => [
			key,
			{
				label: labelOf(key),
				color: key === "other" ? OTHERS_COLOR : (DEFAULT_CHART_COLORS[named.indexOf(key)] ?? OTHERS_COLOR),
			},
		]),
	) as Record<string, { label: string; color: string }>;
}

export const CATEGORY_META = paletteMeta(CITATION_CATEGORIES, (key) => CATEGORY_CONFIG[key].label);
export const PAGE_TYPE_META = paletteMeta(CITATION_PAGE_TYPES, (key) => PAGE_TYPE_CONFIG[key].label);
export const CATEGORY_COLORS = Object.fromEntries(
	Object.entries(CATEGORY_META).map(([category, { color }]) => [category, color]),
);

/** The brand's own pages are marked; every other kind is told apart by its dot. */
export function CategoryPill({ category }: { category: string }) {
	const label = getCategoryLabel(category);
	if (category === "brand") return <Pill tone="brand">{label}</Pill>;
	return (
		<Pill>
			<span className="size-2 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[category] ?? OTHERS_COLOR }} />
			{label}
		</Pill>
	);
}

export const attributionDotClass = (a: "brand" | "competitor" | "other") =>
	a === "brand" ? "bg-marker ring-1 ring-foreground/30" : a === "competitor" ? "bg-chart-2" : "bg-muted-foreground/50";

export function UnderlineTabs<T extends string>({
	tabs,
	activeKey,
	onSelect,
}: {
	tabs: readonly { key: T; label: string }[];
	activeKey: T;
	onSelect: (key: T) => void;
}) {
	return (
		<nav className="-mb-px flex gap-4 overflow-x-auto border-b border-border" aria-label={m.tabs()}>
			{tabs.map(({ key, label }) => (
				<button
					key={key}
					type="button"
					onClick={() => onSelect(key)}
					className={`shrink-0 cursor-pointer whitespace-nowrap pb-2.5 text-sm font-medium transition-colors border-b-2 ${
						activeKey === key
							? "border-foreground text-foreground"
							: "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
					}`}
				>
					{label}
				</button>
			))}
		</nav>
	);
}
