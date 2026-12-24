import type { AuditFinding, AuditResult } from "@workspace/lib/site-audit/types";
import { AddToBoard } from "@/components/add-to-board";
import { CodeBlock } from "@/components/code-block";
import { Section } from "@/components/kit";
import { FINDING_COPY, type SiteDetails } from "@/components/trust/audit-copy";
import { Disclosure } from "@/components/trust/disclosure";
import { formatNumber, pagePath } from "@/components/trust/format";
import { m } from "@/paraglide/messages";

const HIGH_POINTS = 8;
const MEDIUM_POINTS = 2;

function priorityOf(points: number): "high" | "medium" | "low" {
	if (points >= HIGH_POINTS) return "high";
	return points >= MEDIUM_POINTS ? "medium" : "low";
}

function PageList({ urls, origin }: { urls: string[]; origin: string }) {
	return (
		<ul className="space-y-0.5">
			{urls.map((url) => (
				<li key={url} className="truncate">
					<a href={url} target="_blank" rel="noopener noreferrer" className="hover:underline">
						{pagePath(url, origin)}
					</a>
				</li>
			))}
		</ul>
	);
}

function BrokenLinks({ finding, origin }: { finding: AuditFinding; origin: string }) {
	return (
		<ul className="space-y-0.5">
			{finding.links.map((link) => (
				<li key={`${link.from} ${link.to}`} className="wrap-anywhere">
					{m.link_on_page_leads_to({ from: pagePath(link.from, origin), to: pagePath(link.to, origin) })}
				</li>
			))}
		</ul>
	);
}

function boardDetail(finding: AuditFinding): string {
	const copy = FINDING_COPY[finding.key];
	const about = [...finding.crawlers, ...finding.pages].join("\n");
	return [copy.meaning(), copy.fix(), about].filter(Boolean).join("\n\n");
}

function Finding({ finding, result, site }: { finding: AuditFinding; result: AuditResult; site: SiteDetails }) {
	const copy = FINDING_COPY[finding.key];
	const costs = finding.points > 0;
	return (
		<Disclosure
			summary={
				<span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
					<span className="font-medium">{copy.title()}</span>
					<span className="text-sm text-muted-foreground">
						{finding.pages.length > 0 &&
							m.on_count_of_total_pages({ count: finding.pages.length, total: result.pages.length })}
						{costs && (
							<span className="ml-3 inline-block text-right sm:min-w-16 font-medium text-negative">
								{m.minus_points({ points: formatNumber(finding.points) })}
							</span>
						)}
					</span>
				</span>
			}
		>
			<div className="grid gap-x-8 gap-y-4 text-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,15rem)]">
				<div className="min-w-0 space-y-3">
					<p className="max-w-[68ch] text-pretty">{copy.meaning()}</p>
					<div>
						<h4 className="font-medium">{costs ? m.how_to_fix_it() : m.what_you_can_do()}</h4>
						<p className="mt-0.5 max-w-[68ch] text-pretty text-muted-foreground">{copy.fix()}</p>
					</div>
					{copy.snippet && <CodeBlock code={copy.snippet(finding, site)} />}
					{costs && (
						<AddToBoard
							item={{
								title: copy.title(),
								detail: boardDetail(finding),
								category: "technical",
								source: "site-health",
								sourceKey: `site-health:${finding.key}`,
								priority: priorityOf(finding.points),
							}}
						/>
					)}
				</div>
				<div className="min-w-0 space-y-3">
					{finding.crawlers.length > 0 && (
						<div>
							<h4 className="font-medium">{m.crawlers()}</h4>
							<p className="mt-0.5 text-muted-foreground">{finding.crawlers.join(", ")}</p>
						</div>
					)}
					{finding.links.length > 0 ? (
						<div>
							<h4 className="font-medium">{m.links_to_repair()}</h4>
							<div className="mt-0.5 text-muted-foreground">
								<BrokenLinks finding={finding} origin={result.origin} />
							</div>
						</div>
					) : (
						finding.pages.length > 0 && (
							<div>
								<h4 className="font-medium">{m.pages_affected()}</h4>
								<div className="mt-0.5 text-muted-foreground">
									<PageList urls={finding.pages} origin={result.origin} />
								</div>
							</div>
						)
					)}
				</div>
			</div>
		</Disclosure>
	);
}

export function AuditFindings({ result, site }: { result: AuditResult; site: SiteDetails }) {
	const toFix = result.findings.filter((finding) => finding.points > 0);
	const toKnow = result.findings.filter((finding) => finding.points === 0);
	return (
		<>
			<Section title={m.what_to_fix()} description={toFix.length > 0 ? m.what_to_fix_detail() : undefined} flush>
				{toFix.length === 0 ? (
					<p className="px-4 pb-4 text-sm text-muted-foreground">{m.nothing_to_fix()}</p>
				) : (
					<div className="divide-y border-t">
						{toFix.map((finding) => (
							<Finding key={finding.key} finding={finding} result={result} site={site} />
						))}
					</div>
				)}
			</Section>
			<Section title={m.good_to_know()} description={m.good_to_know_detail()} flush>
				<div className="divide-y border-t">
					{toKnow.map((finding) => (
						<Finding key={finding.key} finding={finding} result={result} site={site} />
					))}
					<Disclosure
						summary={
							<span className="font-medium">
								{result.llmsTxt ? m.llms_txt_found_title() : m.llms_txt_missing_title()}
							</span>
						}
					>
						<p className="max-w-[68ch] text-sm text-pretty">{m.llms_txt_meaning()}</p>
					</Disclosure>
				</div>
			</Section>
		</>
	);
}
