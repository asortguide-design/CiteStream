import { type AreaKey, type AuditFinding, CRAWLERS, type FindingKey } from "@workspace/lib/site-audit/types";
import { m } from "@/paraglide/messages";

export const AREA_LABELS: Record<AreaKey, () => string> = {
	access: m.crawlers_let_in,
	open: m.pages_open,
	readable: m.readable_text,
	signals: m.clear_labels,
	discovery: m.easy_to_find,
};

interface FindingCopy {
	title: () => string;
	meaning: () => string;
	fix: () => string;
	/** Something to paste, with the brand's own details where they're known. */
	snippet?: (finding: AuditFinding, site: SiteDetails) => string;
}

export interface SiteDetails {
	origin: string;
	name: string;
}

const robotsGroup = (finding: AuditFinding) =>
	[...finding.crawlers.map((token) => `User-agent: ${token}`), "Allow: /"].join("\n");

const organization = (_: AuditFinding, site: SiteDetails) =>
	[
		'<script type="application/ld+json">',
		// A name containing "</script>" would otherwise end the block early.
		JSON.stringify(
			{ "@context": "https://schema.org", "@type": "Organization", name: site.name, url: site.origin },
			null,
			2,
		).replaceAll("<", "\\u003c"),
		"</script>",
	].join("\n");

export const FINDING_COPY: Record<FindingKey, FindingCopy> = {
	robots_unreachable: {
		title: m.robots_unreachable_title,
		meaning: m.robots_unreachable_meaning,
		fix: m.robots_unreachable_fix,
	},
	search_blocked: {
		title: m.search_blocked_title,
		meaning: m.search_blocked_meaning,
		fix: m.search_blocked_fix,
		snippet: robotsGroup,
	},
	request_blocked: {
		title: m.request_blocked_title,
		meaning: m.request_blocked_meaning,
		fix: m.request_blocked_fix,
		snippet: robotsGroup,
	},
	training_blocked: {
		title: m.training_blocked_title,
		meaning: m.training_blocked_meaning,
		fix: m.training_blocked_fix,
	},
	page_errors: { title: m.page_errors_title, meaning: m.page_errors_meaning, fix: m.page_errors_fix },
	pages_refused: { title: m.pages_refused_title, meaning: m.pages_refused_meaning, fix: m.pages_refused_fix },
	redirects_away: { title: m.redirects_away_title, meaning: m.redirects_away_meaning, fix: m.redirects_away_fix },
	noindex: {
		title: m.noindex_title,
		meaning: m.noindex_meaning,
		fix: m.noindex_fix,
		snippet: () => '<meta name="robots" content="noindex">',
	},
	needs_javascript: {
		title: m.needs_javascript_title,
		meaning: m.needs_javascript_meaning,
		fix: m.needs_javascript_fix,
	},
	title_missing: {
		title: m.title_missing_title,
		meaning: m.title_missing_meaning,
		fix: m.title_missing_fix,
		snippet: (_, site) => `<title>${m.what_this_page_is_about()} | ${site.name}</title>`,
	},
	description_missing: {
		title: m.description_missing_title,
		meaning: m.description_missing_meaning,
		fix: m.description_missing_fix,
		snippet: () => `<meta name="description" content="${m.one_or_two_sentences()}">`,
	},
	structured_data_broken: {
		title: m.structured_data_broken_title,
		meaning: m.structured_data_broken_meaning,
		fix: m.structured_data_broken_fix,
	},
	structured_data_missing: {
		title: m.structured_data_missing_title,
		meaning: m.structured_data_missing_meaning,
		fix: m.structured_data_missing_fix,
		snippet: organization,
	},
	canonical_elsewhere: {
		title: m.canonical_elsewhere_title,
		meaning: m.canonical_elsewhere_meaning,
		fix: m.canonical_elsewhere_fix,
		snippet: (finding) => `<link rel="canonical" href="${finding.pages[0]}">`,
	},
	canonical_missing: {
		title: m.canonical_missing_title,
		meaning: m.canonical_missing_meaning,
		fix: m.canonical_missing_fix,
		snippet: (finding) => `<link rel="canonical" href="${finding.pages[0]}">`,
	},
	h1_count: { title: m.h1_count_title, meaning: m.h1_count_meaning, fix: m.h1_count_fix },
	lang_missing: {
		title: m.lang_missing_title,
		meaning: m.lang_missing_meaning,
		fix: m.lang_missing_fix,
		snippet: () => '<html lang="en">',
	},
	sitemap_missing: {
		title: m.sitemap_missing_title,
		meaning: m.sitemap_missing_meaning,
		fix: m.sitemap_missing_fix,
		snippet: (_, site) => `Sitemap: ${site.origin}/sitemap.xml`,
	},
	sitemap_broken: { title: m.sitemap_broken_title, meaning: m.sitemap_broken_meaning, fix: m.sitemap_broken_fix },
	broken_links: { title: m.broken_links_title, meaning: m.broken_links_meaning, fix: m.broken_links_fix },
	slow_pages: { title: m.slow_pages_title, meaning: m.slow_pages_meaning, fix: m.slow_pages_fix },
};

export const crawlerOf = (token: string) => CRAWLERS.find((crawler) => crawler.token === token);
