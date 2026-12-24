import {
	type AuditResult,
	type CheckedPage,
	CRAWLERS,
	type CrawlerAccess,
	type CrawlerPurpose,
	MIN_WORDS,
	SLOW_MS,
} from "@workspace/lib/site-audit/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { cn } from "@workspace/ui/lib/utils";
import { Meter, Pill, Section, type Tone } from "@/components/kit";
import { AREA_LABELS } from "@/components/trust/audit-copy";
import { formatChange, formatDayAndTime, formatNumber, pagePath } from "@/components/trust/format";
import { m } from "@/paraglide/messages";
import type { SiteAuditEntry } from "@/server/site-health";

export function ScoreBreakdown({ result }: { result: AuditResult }) {
	return (
		<Section title={m.how_the_score_adds_up()}>
			<dl className="space-y-3 text-sm">
				{result.areas.map((area) => (
					<div key={area.key}>
						<div className="flex justify-between gap-3">
							<dt>{AREA_LABELS[area.key]()}</dt>
							<dd className="shrink-0 whitespace-nowrap text-muted-foreground">
								{m.points_of_max({ points: formatNumber(area.points), max: area.max })}
							</dd>
						</div>
						<Meter value={area.points / area.max} className="mt-1.5" />
					</div>
				))}
			</dl>
			<p className="mt-4 text-xs text-pretty text-muted-foreground">{m.score_is_our_estimate()}</p>
		</Section>
	);
}

export function AuditHistory({ audits }: { audits: SiteAuditEntry[] }) {
	return (
		<Section title={m.past_checks()} flush>
			<ul className="divide-y border-t text-sm">
				{audits.map((audit) => (
					<li key={audit.id} className="flex items-baseline justify-between gap-3 px-4 py-2">
						<span className="text-muted-foreground">{formatDayAndTime(audit.checkedAt)}</span>
						<span className="tabular-nums">
							{audit.previousScore !== null && audit.previousScore !== audit.score && (
								<span
									className={cn("mr-3 text-xs", audit.score > audit.previousScore ? "text-positive" : "text-negative")}
								>
									{formatChange(audit.score - audit.previousScore)}
								</span>
							)}
							<span className="font-medium">{audit.score}</span>
						</span>
					</li>
				))}
			</ul>
		</Section>
	);
}

const PURPOSES: { purpose: CrawlerPurpose; title: () => string; detail: () => string }[] = [
	{ purpose: "search", title: m.for_ai_search, detail: m.for_ai_search_detail },
	{ purpose: "request", title: m.for_live_lookups, detail: m.for_live_lookups_detail },
	{ purpose: "training", title: m.for_training, detail: m.for_training_detail },
];

function accessPill(crawler: CrawlerAccess, purpose: CrawlerPurpose): { tone: Tone; label: string } {
	if (crawler.access === "allowed") return { tone: "positive", label: m.let_in() };
	const label = crawler.access === "blocked" ? m.blocked() : m.partly_blocked();
	if (purpose === "training") return { tone: "neutral", label };
	return { tone: crawler.access === "blocked" ? "negative" : "caution", label };
}

export function CrawlerSection({ result }: { result: AuditResult }) {
	const access = new Map(result.crawlers.map((crawler) => [crawler.token, crawler]));
	return (
		<Section title={m.who_your_site_lets_in()} description={m.who_your_site_lets_in_detail()} flush>
			<div className="grid border-t max-lg:divide-y lg:grid-cols-3 lg:divide-x">
				{PURPOSES.map(({ purpose, title, detail }) => (
					<div key={purpose} className="px-4 py-3.5">
						<h3 className="text-sm font-medium">{title()}</h3>
						<p className="mt-0.5 text-xs text-pretty text-muted-foreground lg:min-h-12">{detail()}</p>
						<ul className="mt-2.5 divide-y text-sm">
							{CRAWLERS.filter((crawler) => crawler.purpose === purpose).map((crawler) => {
								const state = access.get(crawler.token);
								const pill = state && accessPill(state, purpose);
								return (
									<li key={crawler.token} className="flex items-center justify-between gap-3 py-2">
										<span className="min-w-0">
											{crawler.company}
											<span className="block truncate text-xs text-muted-foreground">{crawler.token}</span>
										</span>
										{pill && <Pill tone={pill.tone}>{pill.label}</Pill>}
									</li>
								);
							})}
						</ul>
					</div>
				))}
			</div>
		</Section>
	);
}

function pageState(page: CheckedPage): { tone: Tone; label: string } {
	switch (page.state) {
		case "ok":
			return page.reading?.noindex
				? { tone: "negative", label: m.hidden_from_search() }
				: { tone: "positive", label: m.opens() };
		case "refused":
			return { tone: "caution", label: m.refused_status({ status: page.status ?? "" }) };
		case "error":
			return { tone: "negative", label: m.error_status({ status: page.status ?? "" }) };
		case "offsite":
			return { tone: "caution", label: m.leaves_your_site() };
		case "unreachable":
			return { tone: "negative", label: m.no_answer() };
	}
}

export function PagesTable({ result }: { result: AuditResult }) {
	return (
		<Section
			title={m.pages_we_read()}
			description={result.incomplete ? m.pages_we_read_incomplete() : m.pages_we_read_detail()}
			flush
		>
			<Table className="border-t">
				<TableHeader>
					<TableRow>
						<TableHead className="pl-4">{m.page_column()}</TableHead>
						<TableHead>{m.status()}</TableHead>
						<TableHead className="text-right">{m.words_without_scripts()}</TableHead>
						<TableHead className="pr-4 text-right">{m.answer_time()}</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{result.pages.map((page) => {
						const state = pageState(page);
						return (
							<TableRow key={page.url}>
								<TableCell className="max-w-80 min-w-48 pl-4">
									<a
										href={page.url}
										target="_blank"
										rel="noopener noreferrer"
										className="block truncate font-medium hover:underline"
									>
										{page.reading?.title ?? pagePath(page.url, result.origin)}
									</a>
									<span className="block truncate text-xs text-muted-foreground">
										{pagePath(page.url, result.origin)}
										{page.cited && ` · ${m.cited_by_ai()}`}
									</span>
								</TableCell>
								<TableCell>
									<Pill tone={state.tone}>{state.label}</Pill>
								</TableCell>
								<TableCell
									className={cn(
										"text-right tabular-nums",
										page.reading && page.reading.words < MIN_WORDS && "font-medium text-negative",
									)}
								>
									{page.reading ? formatNumber(page.reading.words) : "-"}
								</TableCell>
								<TableCell
									className={cn("pr-4 text-right tabular-nums", (page.ms ?? 0) > SLOW_MS && "font-medium text-caution")}
								>
									{page.ms === null ? "-" : m.count_seconds({ count: formatNumber(page.ms / 1000) })}
								</TableCell>
							</TableRow>
						);
					})}
				</TableBody>
			</Table>
		</Section>
	);
}
