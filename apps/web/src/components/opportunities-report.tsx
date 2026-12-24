import { IconCategory } from "@tabler/icons-react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useId, useState } from "react";
import { FilterMenu } from "@/components/act/filter-menu";
import { CATEGORY_LABELS } from "@/components/act/labels";
import { AddToBoard } from "@/components/add-to-board";
import { BrandPromptLink } from "@/components/brand-prompt-link";
import { Pill, Section } from "@/components/kit";
import { useOpportunitySources } from "@/hooks/use-opportunities";
import { useBrandParams } from "@/hooks/use-route-params";
import { draftSearchFor } from "@/lib/content-formats";
import { opportunityKey } from "@/lib/opportunity-key";
import { m } from "@/paraglide/messages";
import type { OpportunitySource } from "@/server/library-core";
import type { CitedPage, OpportunitiesReport as OpportunitiesReportData, ReportPrompt } from "@/server/opportunities";

type Opportunity = OpportunitiesReportData["opportunities"][number];

const CATEGORIES = ["creation", "existing-content", "outreach", "social"] as const;

function EvidenceList({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
	return (
		<div className="min-w-0">
			<h4 className="text-xs font-medium text-muted-foreground">{title}</h4>
			{children.length > 0 ? (
				<ul className="mt-1 space-y-1 text-sm">{children}</ul>
			) : (
				<p className="mt-1 text-sm text-pretty text-muted-foreground">{empty}</p>
			)}
		</div>
	);
}

function PromptItem({ prompt }: { prompt: ReportPrompt }) {
	return (
		<li className="text-pretty">
			{prompt.promptId ? (
				<BrandPromptLink promptId={prompt.promptId} className="hover:underline">
					{prompt.text}
				</BrandPromptLink>
			) : (
				prompt.text
			)}
		</li>
	);
}

function PageItem({ page }: { page: CitedPage }) {
	return (
		<li className="min-w-0">
			<a href={page.url} target="_blank" rel="noopener noreferrer" className="block truncate hover:underline">
				{page.title || page.url}
			</a>
			<span className="block truncate text-xs text-muted-foreground">{page.domain}</span>
		</li>
	);
}

function LibrarySources({ sources }: { sources: OpportunitySource[] }) {
	return (
		<div className="min-w-0 sm:col-span-3">
			<h4 className="text-xs font-medium text-muted-foreground">
				{m.from_your_library()} · {m.only_admins_see_this()}
			</h4>
			<ul className="mt-1 space-y-2 text-sm">
				{sources.map((source) => (
					<li key={source.id} className="max-w-[80ch] text-pretty">
						{source.point}
						<span className="block text-xs break-words text-muted-foreground">{source.document}</span>
					</li>
				))}
			</ul>
		</div>
	);
}

function OpportunityRow({ opportunity: o, sources }: { opportunity: Opportunity; sources: OpportunitySource[] }) {
	const params = useBrandParams();
	const [open, setOpen] = useState(false);
	const evidenceId = useId();
	const promptIds = o.relatedPrompts.flatMap((prompt) => prompt.promptId ?? []);
	const sourceKey = opportunityKey(o);
	const canDraft = o.category === "creation" || o.category === "existing-content";

	return (
		<li className="px-4 py-4">
			<div className="grid gap-x-8 gap-y-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
				<div className="min-w-0">
					<h3 className="text-[0.9375rem] font-semibold text-pretty">{o.title}</h3>
					<p className="mt-1 max-w-[75ch] text-sm text-pretty text-muted-foreground">{o.why}</p>
					<p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
						<Pill>{CATEGORY_LABELS[o.category]()}</Pill>
						<Button
							variant="link"
							size="sm"
							className="h-auto p-0 text-[0.8125rem]"
							aria-expanded={open}
							aria-controls={evidenceId}
							onClick={() => setOpen(!open)}
						>
							{open ? m.hide_evidence() : m.show_evidence()}
						</Button>
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{canDraft && (
						<Link
							to="/app/org/$org/brand/$brand/content"
							params={params}
							search={draftSearchFor({ title: o.title, detail: o.why, promptIds, sourceKey })}
							className={buttonVariants({ variant: "ghost", size: "sm" })}
						>
							{m.write_draft()}
						</Link>
					)}
					<AddToBoard
						item={{ title: o.title, detail: o.why, category: o.category, source: "opportunity", sourceKey, promptIds }}
					/>
				</div>
			</div>
			<div id={evidenceId} className={cn("mt-3 grid gap-x-8 gap-y-4 border-t pt-3 sm:grid-cols-3", !open && "hidden")}>
				<EvidenceList title={m.questions_it_helps()} empty={m.no_questions_linked()}>
					{o.relatedPrompts.map((prompt) => (
						<PromptItem key={prompt.text} prompt={prompt} />
					))}
				</EvidenceList>
				<EvidenceList title={m.your_pages_cited()} empty={m.none_of_your_pages()}>
					{o.yourCitations.map((page) => (
						<PageItem key={page.url} page={page} />
					))}
				</EvidenceList>
				<EvidenceList title={m.rival_pages_cited()} empty={m.no_rival_pages()}>
					{o.competitorCitations.map((page) => (
						<PageItem key={page.url} page={page} />
					))}
				</EvidenceList>
				{sources.length > 0 && <LibrarySources sources={sources} />}
			</div>
		</li>
	);
}

function Notes({ title, items }: { title: string; items: string[] }) {
	if (items.length === 0) return null;
	return (
		<Section title={title}>
			<ul className="list-disc space-y-1.5 pl-4 text-sm marker:text-muted-foreground">
				{items.map((item) => (
					<li key={item} className="max-w-[80ch] text-pretty">
						{item}
					</li>
				))}
			</ul>
		</Section>
	);
}

export function OpportunitiesReport({ report }: { report: OpportunitiesReportData }) {
	const navigate = useNavigate();
	const wanted = useSearch({ strict: false, select: (s) => (s as { category?: string }).category });
	const present = CATEGORIES.filter((category) => report.opportunities.some((o) => o.category === category));
	const category = CATEGORIES.find((known) => known === wanted);
	const { data: sources } = useOpportunitySources();
	const shown = report.opportunities.filter((o) => !category || o.category === category);

	return (
		<div className="space-y-4">
			<Notes title={m.the_short_version()} items={report.summary} />
			<Section
				flush
				title={m.count_opportunities({ count: shown.length })}
				actions={
					<FilterMenu
						icon={<IconCategory className="size-3.5" />}
						value={category}
						options={[
							{ value: "all", label: m.all_categories() },
							...present.map((value) => ({ value, label: CATEGORY_LABELS[value]() })),
						]}
						onChange={(next) =>
							navigate({
								to: ".",
								search: (prev: Record<string, unknown>) => ({ ...prev, category: next }),
								replace: true,
								resetScroll: false,
							})
						}
					/>
				}
			>
				{shown.length === 0 ? (
					<p className="px-4 pb-4 text-sm text-muted-foreground">{m.no_opportunities_in_category()}</p>
				) : (
					<ul className="divide-y border-t">
						{shown.map((opportunity) => (
							<OpportunityRow
								key={opportunity.title}
								opportunity={opportunity}
								sources={sources?.[opportunityKey(opportunity)] ?? []}
							/>
						))}
					</ul>
				)}
			</Section>
			<Notes title={m.reality_check()} items={report.risks} />
			<p className="text-xs text-muted-foreground">{m.ai_can_make_mistakes()}</p>
		</div>
	);
}
