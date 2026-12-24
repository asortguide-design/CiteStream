import { IconLinkPlus, IconListSearch } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { BACKLINKS_MONTHLY_MINIMUM_USD, CHECK_COST_USD, type SearchKind } from "@workspace/lib/search-data/types";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import { type ReactNode, useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { EmptyState, LoadFailed, Section } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { SearchImportDialog } from "@/components/search/import-dialog";
import { formatDayAndTime, formatNumber } from "@/components/trust/format";
import { useBrandParams } from "@/hooks/use-route-params";
import { useSearchWrites } from "@/hooks/use-search-data";
import { countryName } from "@/lib/market-names";
import { formatMoney } from "@/lib/money";
import type { SearchProvider, SearchView } from "@/lib/search-data";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { BacklinksPage, KeywordsPage, SearchSource } from "@/server/search-data";

type Page = KeywordsPage | BacklinksPage;

const COPY = {
	keywords: {
		icon: IconListSearch,
		title: m.keywords,
		subtitle: m.keywords_subtitle,
		empty: m.no_keywords_yet,
	},
	backlinks: {
		icon: IconLinkPlus,
		title: m.backlinks,
		subtitle: m.backlinks_subtitle,
		empty: m.no_backlinks_yet,
	},
};

const SOURCE_LABELS: Record<SearchSource, () => string> = {
	search_console: m.source_search_console,
	import: m.source_import,
	dataforseo: m.source_dataforseo,
};

const dollars = (value: number) => formatMoney(value, "USD");

function costNote(kind: SearchKind, page: Page): string {
	if (page.provider === "search_console") return m.check_is_free();
	if (kind === "backlinks") {
		return `${m.check_costs({ price: dollars(CHECK_COST_USD.backlinks) })} ${m.backlinks_need_plan({ price: `$${BACKLINKS_MONTHLY_MINIMUM_USD}` })}`;
	}
	const later = dollars(CHECK_COST_USD.keywords);
	return page.checks.some((check) => check.source === "dataforseo")
		? m.check_costs({ price: later })
		: m.check_costs_first({ price: dollars(CHECK_COST_USD.keywords + CHECK_COST_USD.keywordHistory), later });
}

function SitePicker({ page, onPick }: { page: Page; onPick: (domain: string | undefined) => void }) {
	if (page.sites.length < 2) return null;
	const labels = Object.fromEntries(page.sites.map((site) => [site.domain, site.name]));
	return (
		<Select
			items={labels}
			value={page.site.domain}
			onValueChange={(value) => onPick(page.sites.find((site) => site.domain === value && !site.isBrand)?.domain)}
		>
			<SelectTrigger aria-label={m.which_site()}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{page.sites.map((site) => (
					<SelectItem key={site.domain} value={site.domain}>
						{site.name}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

function SourcePicker({ page, onPick }: { page: Page; onPick: (from: SearchProvider) => void }) {
	if (page.providers.length < 2) return null;
	const labels = Object.fromEntries(page.providers.map((provider) => [provider, SOURCE_LABELS[provider]()]));
	return (
		<Select items={labels} value={page.provider} onValueChange={(value) => value && onPick(value)}>
			<SelectTrigger aria-label={m.which_source()}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{page.providers.map((provider) => (
					<SelectItem key={provider} value={provider}>
						{labels[provider]}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

export function PastChecks({ page }: { page: Page }) {
	return (
		<Section title={m.past_checks()} flush>
			<ul className="divide-y border-t text-sm">
				{page.checks.map((check) => (
					<li key={check.id} className="flex items-baseline justify-between gap-3 px-4 py-2">
						<span className="min-w-0 text-muted-foreground">
							{formatDayAndTime(check.checkedAt)}
							<span className="block text-xs">{SOURCE_LABELS[check.source]()}</span>
						</span>
						<span className="font-medium tabular-nums">{m.total_figure({ count: formatNumber(check.total) })}</span>
					</li>
				))}
			</ul>
		</Section>
	);
}

function SourcesLink() {
	return (
		<Link
			to="/app/org/$org/brand/$brand/search-sources"
			params={useBrandParams()}
			className={buttonVariants({ variant: "outline" })}
		>
			{m.open_data_sources()}
		</Link>
	);
}

function howToStart(kind: SearchKind, page: Page): string[] {
	if (page.provider === "dataforseo") {
		if (!page.canCheck) return [m.search_no_credentials()];
		return [kind === "keywords" ? m.no_keywords_dataforseo() : m.no_backlinks_dataforseo(), costNote(kind, page)];
	}
	if (page.canCheck) return [m.no_keywords_console_ready()];
	if (!page.site.isBrand) return [m.rival_needs_other_source()];
	return kind === "keywords" ? [m.no_keywords_yet_detail(), m.or_connect_console()] : [m.no_backlinks_yet_detail()];
}

function NothingYet({ kind, page, actions }: { kind: SearchKind; page: Page; actions: ReactNode }) {
	const { icon, empty } = COPY[kind];
	if (!page.provider) {
		return (
			<EmptyState icon={icon} title={m.no_source_on()} action={<SourcesLink />}>
				{m.no_source_on_detail()}
			</EmptyState>
		);
	}
	return (
		<EmptyState
			icon={icon}
			title={empty({ site: page.site.domain })}
			action={<div className="flex flex-wrap gap-2">{actions}</div>}
		>
			<div className="space-y-2">
				{howToStart(kind, page).map((line) => (
					<p key={line}>{line}</p>
				))}
			</div>
		</EmptyState>
	);
}

function whereFiguresComeFrom(kind: SearchKind, page: Page): string {
	if (page.source === "import") return m.figures_from_file();
	if (page.source === "search_console") return m.figures_from_console();
	if (kind === "backlinks") return m.figures_from_dataforseo();
	return m.figures_from_dataforseo_country({ country: countryName(page.market.country) });
}

function Actions({
	page,
	check,
	onImport,
}: {
	page: Page;
	check: ReturnType<typeof useSearchWrites>["check"];
	onImport: () => void;
}) {
	const { provider } = page;
	return (
		<>
			{provider && page.canCheck && (
				<Button onClick={() => check.mutate(provider)} disabled={check.isPending}>
					{check.isPending && <Spinner className="size-3.5" />}
					{check.isPending ? m.checking_site() : m.check_now()}
				</Button>
			)}
			{provider === "search_console" && (
				<Button variant="outline" onClick={onImport}>
					{m.import_csv()}
				</Button>
			)}
			{provider && !page.canCheck && !page.data && <SourcesLink />}
		</>
	);
}

function Loading({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
	if (failed) return <LoadFailed onRetry={onRetry} />;
	return (
		<div className="space-y-5" aria-busy="true">
			<Skeleton className="h-24" />
			<Skeleton className="h-80" />
		</div>
	);
}

/** What the two search pages share: whose site, where the figures come from, and how to get newer ones. */
export function SearchScreen<P extends Page>({
	kind,
	query,
	view,
	onView,
	children,
}: {
	kind: SearchKind;
	query: { data: P | undefined; isError: boolean; refetch: () => unknown };
	view: SearchView;
	onView: (view: SearchView) => void;
	children: (page: P) => ReactNode;
}) {
	const [importing, setImporting] = useState(false);
	const { check, importFile } = useSearchWrites(kind, view.site);
	const errorMessage = useWriteErrorMessage();
	const page = query.data;
	const header = { title: COPY[kind].title(), subtitle: COPY[kind].subtitle() };
	if (!page) {
		return (
			<PageHeader {...header}>
				<Loading failed={query.isError} onRetry={() => query.refetch()} />
			</PageHeader>
		);
	}

	const buttons = <Actions page={page} check={check} onImport={() => setImporting(true)} />;
	const show = (change: SearchView) => {
		check.reset();
		onView({ ...view, ...change });
	};

	return (
		<PageHeader
			{...header}
			actions={
				<>
					<SourcePicker page={page} onPick={(from) => show({ from })} />
					<SitePicker page={page} onPick={(site) => show({ site })} />
					{page.data && buttons}
				</>
			}
		>
			<div className="space-y-5">
				<p role="status" className="text-sm text-muted-foreground empty:hidden">
					{check.isPending && (page.provider === "dataforseo" ? m.checking_site_detail() : m.asking_google())}
				</p>
				<FormError message={check.error && errorMessage(check.error, m.couldnt_check_search())} />
				{page.data ? (
					<>
						{children(page)}
						<p className="max-w-[75ch] text-sm text-pretty text-muted-foreground">
							{whereFiguresComeFrom(kind, page)} {page.canCheck && costNote(kind, page)}
						</p>
					</>
				) : (
					<NothingYet kind={kind} page={page} actions={buttons} />
				)}
			</div>
			<SearchImportDialog
				kind={kind}
				site={page.site.domain}
				open={importing}
				onOpenChange={setImporting}
				importFile={importFile}
			/>
		</PageHeader>
	);
}
