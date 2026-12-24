import { Button } from "@workspace/ui/components/button";
import { Spinner } from "@workspace/ui/components/spinner";
import { Section } from "@/components/kit";
import { SiteIcon } from "@/components/site-icon";
import type { DiscoveredDomain } from "@/lib/rivals";
import { m } from "@/paraglide/messages";

/** Sites AI keeps citing that might be rivals; whether they are is the reader's call. */
export function DiscoveredDomains({
	domains,
	onTrack,
	tracking,
	full,
}: {
	domains: DiscoveredDomain[];
	onTrack: (domain: DiscoveredDomain) => void;
	/** The domain being added right now. */
	tracking: string | null;
	full: boolean;
}) {
	return (
		<Section title={m.could_these_be_rivals()} description={m.could_these_be_rivals_detail()} flush>
			{domains.length === 0 ? (
				<p className="border-t px-4 py-4 text-sm text-muted-foreground">{m.no_new_domains()}</p>
			) : (
				<ul className="divide-y border-t">
					{domains.map((found) => (
						<li key={found.domain} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
							<SiteIcon domain={found.domain} size="md" />
							<div className="min-w-0 flex-1 basis-52">
								<span className="font-medium">{found.domain}</span>
								<a
									href={found.page.url}
									target="_blank"
									rel="noopener noreferrer"
									className="block truncate text-xs text-muted-foreground hover:underline"
								>
									{found.page.title ?? found.page.url}
								</a>
							</div>
							<span className="text-muted-foreground">
								{m.cited_across_questions({ count: found.citations, questions: found.questions })}
							</span>
							<Button
								size="sm"
								variant="outline"
								disabled={full || tracking !== null}
								aria-label={m.track_domain_named({ domain: found.domain })}
								onClick={() => onTrack(found)}
							>
								{tracking === found.domain && <Spinner className="size-3.5" />}
								{m.track()}
							</Button>
						</li>
					))}
				</ul>
			)}
		</Section>
	);
}
