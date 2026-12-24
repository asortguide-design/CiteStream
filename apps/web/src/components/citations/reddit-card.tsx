import { IconChevronDown, IconExternalLink } from "@tabler/icons-react";
import { useState } from "react";
import { formatUrlForDisplay } from "@/components/citations/shared";
import { InfoTitle } from "@/components/info-tip";
import { Pill, Section } from "@/components/kit";
import { ListPagination, usePagedList } from "@/components/list-pagination";
import type { Subreddit } from "@/lib/subreddits";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

const SUBREDDITS_PAGE_SIZE = 8;

export function RedditCard({ subreddits }: { subreddits: Subreddit[] }) {
	const [expandedSubreddit, setExpandedSubreddit] = useState<string | null>(null);
	const { page, setPage, pageItems, totalItems } = usePagedList(subreddits, SUBREDDITS_PAGE_SIZE);

	return (
		<Section
			title={<InfoTitle title={m.reddit()}>{m.reddit_communities_most_frequently()}</InfoTitle>}
			description={m.top_cited_subreddits_which()}
		>
			<div className="divide-y divide-border">
				{pageItems.map((sub) => {
					const isExpanded = expandedSubreddit === sub.name;
					return (
						<div key={sub.name}>
							<div className="flex items-center justify-between py-2">
								<button
									type="button"
									onClick={() => setExpandedSubreddit(isExpanded ? null : sub.name)}
									className="flex items-center gap-1.5 min-w-0 cursor-pointer group"
								>
									<IconChevronDown
										className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${isExpanded ? "" : "-rotate-90"}`}
									/>
									<span className="text-sm font-medium text-foreground group-hover:underline truncate">{sub.name}</span>
									{sub.allNew && <Pill tone="positive">{m.new_badge()}</Pill>}
									{!sub.allNew && sub.newPages > 0 && (
										<span className="text-xs text-positive whitespace-nowrap">
											{m.new_pages_count({ newPages: sub.newPages })}
										</span>
									)}
									{sub.hasDropped && (
										<span className="text-xs text-negative whitespace-nowrap">{m.some_dropped()}</span>
									)}
								</button>
								<div className="flex items-center gap-2 shrink-0 ml-3">
									<span className="text-sm font-semibold tabular-nums">{sub.count.toLocaleString(getLocale())}</span>
									<a
										href={`https://reddit.com/${sub.name}`}
										target="_blank"
										rel="noopener noreferrer"
										onClick={(e) => e.stopPropagation()}
										className="text-muted-foreground hover:text-foreground transition-colors"
									>
										<IconExternalLink className="h-3.5 w-3.5" />
									</a>
								</div>
							</div>
							{isExpanded && sub.urls.length > 0 && (
								<div className="pl-5 pb-2 space-y-0.5">
									{sub.urls.map((u) => (
										<a
											key={u.url}
											href={u.url}
											target="_blank"
											rel="noopener noreferrer"
											className="flex items-center justify-between py-1 group text-xs"
										>
											<span className="text-muted-foreground group-hover:text-foreground group-hover:underline truncate min-w-0 flex items-center gap-1.5">
												{u.title || formatUrlForDisplay(u.url)}
												{u.isNew && <Pill tone="positive">{m.new_badge()}</Pill>}
											</span>
											<span className="tabular-nums text-muted-foreground shrink-0 ml-3">
												{u.count.toLocaleString(getLocale())}
											</span>
										</a>
									))}
								</div>
							)}
						</div>
					);
				})}
			</div>
			<ListPagination page={page} pageSize={SUBREDDITS_PAGE_SIZE} totalItems={totalItems} onPageChange={setPage} />
		</Section>
	);
}
