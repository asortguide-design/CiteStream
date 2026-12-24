import { IconChevronRight } from "@tabler/icons-react";
import { getModelMeta } from "@workspace/config/models";
import type { MentionAssessment, RunMentionAssessments } from "@workspace/lib/mentions";
import { ModelIcon } from "@workspace/ui/brand/model-icon";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Marked, Ref } from "@/components/kit";
import { ResponseMarkdown } from "@/components/response-markdown";
import { SiteIcon } from "@/components/site-icon";
import { dateFormatter } from "@/lib/date-formatter";
import { HIGHLIGHT_CLASS, type MarkRange, splitHighlights } from "@/lib/highlight";
import { passageRange } from "@/lib/passage";
import { isSentiment, SENTIMENT_STYLES, type Sentiment } from "@/lib/sentiment";
import { skeletonRows } from "@/lib/skeleton-rows";
import { m } from "@/paraglide/messages";
import type { RunSource } from "@/server/run-sources";

const NO_SOURCES: RunSource[] = [];

export interface ResponseCardRun {
	model: string;
	version: string;
	createdAt: Date | string;
	webQueries: string[] | null;
	brandMentioned: boolean;
	competitorsMentioned: string[] | null;
	/** Null when mentions came from substring matching, or when `text` isn't the stored text the offsets index. */
	mentionAssessments: RunMentionAssessments | null;
	rawOutput: unknown;
}

const formatDate = (value: Date | string) =>
	dateFormatter({ year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(
		new Date(value),
	);

const formatRawOutput = (rawOutput: unknown) =>
	typeof rawOutput === "string" ? rawOutput : JSON.stringify(rawOutput, null, 2);

/** Longer answers fold, so a list of them can be scanned. */
const FOLDED = "max-h-72";

/** Unfolds for a chosen passage, which could otherwise sit out of sight below the fold. */
function FoldedAnswer({ children, unfold }: { children: ReactNode; unfold: boolean }) {
	const ref = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	const [overflows, setOverflows] = useState(false);
	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		const measure = () => setOverflows(element.scrollHeight > element.clientHeight + 1);
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	useEffect(() => {
		if (!unfold) return;
		setOpen(true);
		// After the answer has unfolded, so the passage is where it will stay.
		const frame = requestAnimationFrame(() =>
			ref.current?.querySelector("[data-passage]")?.scrollIntoView({ block: "nearest" }),
		);
		return () => cancelAnimationFrame(frame);
	}, [unfold]);
	return (
		<div>
			<div ref={ref} className={cn("overflow-hidden", !open && FOLDED, !open && overflows && "border-b border-dashed")}>
				{children}
			</div>
			{(overflows || open) && (
				<Button variant="link" size="sm" className="mt-1 px-0" aria-expanded={open} onClick={() => setOpen(!open)}>
					{open ? m.show_less_of_answer() : m.show_full_answer()}
				</Button>
			)}
		</div>
	);
}

interface Backing {
	key: string;
	label: string;
	content: ReactNode;
}

/** What's behind the answer, one part at a time so a list of cards stays short. */
function BehindTheAnswer({ parts, initial }: { parts: Backing[]; initial?: string }) {
	const [open, setOpen] = useState(initial);
	const shown = parts.find((part) => part.key === open);
	return (
		<footer className="border-t">
			<div className="flex flex-wrap gap-x-5 px-4">
				{parts.map(({ key, label }) => (
					<button
						key={key}
						type="button"
						aria-expanded={open === key}
						onClick={() => setOpen(open === key ? undefined : key)}
						className={cn(
							"flex items-center gap-1 py-2.5 text-sm hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
							open === key ? "font-medium text-foreground" : "text-muted-foreground",
						)}
					>
						<IconChevronRight className={cn("size-4 transition-transform", open === key && "rotate-90")} />
						{label}
					</button>
				))}
			</div>
			{shown && <div className="px-4 pt-1 pb-4">{shown.content}</div>}
		</footer>
	);
}

function SourceList({ sources }: { sources: RunSource[] }) {
	return (
		<ol className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
			{sources.map((source, index) => (
				<li key={source.url} className="flex min-w-0 items-baseline gap-2">
					<Ref n={index + 1} className="shrink-0" />
					<a
						href={source.url}
						target="_blank"
						rel="noopener noreferrer"
						title={source.url}
						className="min-w-0 truncate hover:underline"
					>
						<span className="font-medium">{source.domain}</span>
						{source.title && <span className="text-muted-foreground"> {source.title}</span>}
					</a>
				</li>
			))}
		</ol>
	);
}

export function ResponseCard({
	run,
	text,
	prompt,
	highlight,
	brandName,
	domainFor,
	sources = NO_SOURCES,
}: {
	run: ResponseCardRun;
	text: string;
	highlight?: string;
	prompt?: ReactNode;
	brandName?: string;
	domainFor: (name: string) => string | undefined;
	/** What the answer cited, in order; each is numbered in the text and listed below it. */
	sources?: RunSource[];
}) {
	const [selected, setSelected] = useState<string | null>(null);
	const companies = mentionedCompanies(run, text, brandName);
	const markRange = passageMark(companies.find((c) => c.name === selected));
	const { label, iconId } = getModelMeta(run.model);
	const queries = [...new Set<string>(run.webQueries ?? [])];
	const parts: Backing[] = [
		{
			key: "sources",
			label: m.sources_cited_count({ count: sources.length }),
			content: sources.length > 0 && <SourceList sources={sources} />,
		},
		{
			key: "queries",
			label: m.web_queries_count({ count: queries.length }),
			content: queries.length > 0 && (
				<ul className="space-y-1 text-sm">
					{queries.map((query) => (
						<li key={query}>{query}</li>
					))}
				</ul>
			),
		},
		{
			key: "raw",
			label: m.raw_output(),
			content: (
				<pre className="max-h-64 overflow-auto rounded-md bg-muted/60 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
					<Highlighted
						text={formatRawOutput(run.rawOutput)}
						// The JSON shows strings escaped, so the term is too.
						term={highlight && JSON.stringify(highlight).slice(1, -1)}
					/>
				</pre>
			),
		},
	].filter((part) => part.content);
	return (
		<article className="overflow-hidden rounded-lg border bg-card">
			<header className="space-y-2.5 px-4 pt-3.5 pb-3">
				<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
					{prompt && <div className="min-w-0 text-[0.9375rem] font-semibold text-pretty">{prompt}</div>}
					<p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
						<span className="inline-flex items-center gap-1.5 font-medium text-foreground">
							<ModelIcon iconId={iconId} className="size-4" />
							{label}
						</span>
						{run.version && run.version !== run.model && <span title={m.version()}>{run.version}</span>}
						<time dateTime={new Date(run.createdAt).toISOString()} title={m.evaluated()}>
							{formatDate(run.createdAt)}
						</time>
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
					<span className="text-sm text-muted-foreground">{m.brands_mentioned()}</span>
					<MentionedBrands companies={companies} selected={selected} onSelect={setSelected} domainFor={domainFor} />
				</div>
			</header>
			{text && (
				<div className="border-t px-4 py-4">
					<FoldedAnswer unfold={selected !== null}>
						<ResponseMarkdown
							highlight={highlight}
							markRange={markRange}
							names={{
								brand: companies.find((c) => c.isBrand)?.name,
								rivals: companies.flatMap((c) => (c.isBrand ? [] : c.name)),
							}}
							sources={sources}
						>
							{text}
						</ResponseMarkdown>
					</FoldedAnswer>
				</div>
			)}
			{/* The raw output is all there is to read when no answer could be made out in it, so it starts open then. */}
			<BehindTheAnswer parts={parts} initial={text ? undefined : "raw"} />
		</article>
	);
}

interface MentionedCompany {
	name: string;
	isBrand: boolean;
	record?: MentionAssessment;
	sentiment?: Sentiment;
	passage: { start: number; end: number } | null;
}

/** The brand first, then competitors in the order the answer names them. */
function mentionedCompanies(run: ResponseCardRun, text: string, brandName?: string): MentionedCompany[] {
	const company = (name: string, isBrand: boolean, record?: MentionAssessment): MentionedCompany => ({
		name,
		isBrand,
		record,
		sentiment: isSentiment(record?.sentiment) ? record.sentiment : undefined,
		passage: record ? passageRange(text, record) : null,
	});
	return [
		...(run.brandMentioned && brandName ? [company(brandName, true, run.mentionAssessments?.brand)] : []),
		...[...new Set(run.competitorsMentioned ?? [])].map((name) =>
			company(name, false, run.mentionAssessments?.competitors[name]),
		),
	];
}

const ordinal = (n: number) => {
	const suffix = ["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th";
	return `${n}${suffix}`;
};

function badgeTip(company: MentionedCompany): string {
	const parts: string[] = [];
	if (company.record?.position)
		parts.push(m.named_position_among_tracked({ position: ordinal(company.record.position) }));
	if (company.passage) parts.push(m.click_to_mark_passage());
	return parts.join(" ");
}

/**
 * A badge per company with its position and the answer's sentiment toward it. Clicking one marks the
 * passage its assessment rests on in the answer below; clicking it again clears the mark.
 */
function MentionedBrands({
	companies,
	selected,
	onSelect,
	domainFor,
}: {
	companies: MentionedCompany[];
	selected: string | null;
	onSelect: (name: string | null) => void;
	domainFor: (name: string) => string | undefined;
}) {
	if (companies.length === 0) return <span className="text-xs text-muted-foreground">{m.none()}</span>;
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			{companies.map((company) => {
				const { sentiment } = company;
				const canShow = company.passage !== null;
				const active = selected === company.name;
				const tip = badgeTip(company);
				const content = (
					<>
						<SiteIcon domain={domainFor(company.name)} size="xs" />
						{company.isBrand ? <Marked>{company.name}</Marked> : company.name}
						{company.record?.position !== undefined && (
							<span className="tabular-nums text-muted-foreground">#{company.record.position}</span>
						)}
						{sentiment && (
							<>
								<span className="h-3 w-px bg-border" />
								<span className={cn("font-medium", SENTIMENT_STYLES[sentiment].text)}>
									{SENTIMENT_STYLES[sentiment].label}
								</span>
							</>
						)}
					</>
				);
				const className = cn(
					"inline-flex h-6 items-center gap-1.5 rounded-md border px-2 text-xs transition-colors",
					company.isBrand && "font-semibold",
				);
				// Only a badge with a passage to mark is a control; the rest are plain labels.
				if (!canShow) {
					return (
						<span key={company.name} title={tip || undefined} className={className}>
							{content}
						</span>
					);
				}
				return (
					<button
						key={company.name}
						type="button"
						aria-pressed={active}
						title={tip || undefined}
						onClick={() => onSelect(active ? null : company.name)}
						className={cn(
							className,
							"cursor-pointer hover:bg-muted/60",
							active && sentiment && cn("border-transparent", SENTIMENT_STYLES[sentiment].soft),
							active && !sentiment && "border-transparent bg-muted",
						)}
					>
						{content}
					</button>
				);
			})}
		</div>
	);
}

function passageMark(company?: MentionedCompany): MarkRange | undefined {
	if (!company?.passage) return undefined;
	const tint = company.sentiment ? SENTIMENT_STYLES[company.sentiment].soft : "bg-muted";
	return { ...company.passage, className: cn("rounded-sm px-0.5 text-inherit", tint) };
}

function Highlighted({ text, term }: { text: string; term?: string }) {
	if (!term) return text;
	let offset = 0;
	return splitHighlights(text, term).map((part) => {
		const key = offset;
		offset += part.text.length;
		return part.match ? (
			<mark key={key} className={HIGHLIGHT_CLASS}>
				{part.text}
			</mark>
		) : (
			<span key={key}>{part.text}</span>
		);
	});
}

export function ResponseCardSkeletons({ count }: { count: number }) {
	return (
		<div className="space-y-4">
			{skeletonRows(count).map((row) => (
				<div key={row} className="space-y-3 rounded-lg border bg-card p-4">
					<div className="flex justify-between gap-6">
						<Skeleton className="h-5 w-1/2" />
						<Skeleton className="h-5 w-40" />
					</div>
					<Skeleton className="h-6 w-2/3" />
					<Skeleton className="h-28 w-full" />
				</div>
			))}
		</div>
	);
}
