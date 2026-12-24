import { createFileRoute, Link } from "@tanstack/react-router";
import { MIN_ANSWERS } from "@workspace/lib/compare-shares";
import { CountryFlag } from "@workspace/ui/brand/country-flag";
import { buttonVariants } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";
import { AskInCities } from "@/components/ask-in-cities";
import { BrandPromptLink } from "@/components/brand-prompt-link";
import { ALL_MODELS_VALUE, FilterBar } from "@/components/filter-bar";
import { EmptyState, LoadFailed, Marked, Meter, Pill, Section } from "@/components/kit";
import { FilterSection, PageHeader } from "@/components/page-header";
import { SiteIcon } from "@/components/site-icon";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useListFilters } from "@/hooks/use-list-filters";
import { useMarkets } from "@/hooks/use-markets";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { useBrandParams } from "@/hooks/use-route-params";
import { useSiteIcons } from "@/hooks/use-site-icons";
import type { CompanyRate, MarketQuestion, MarketRow, Place, QuestionCell } from "@/lib/market-breakdown";
import { countryName, languageName } from "@/lib/market-names";
import { METRIC_META } from "@/lib/overview-metrics";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { MarketsResponse } from "@/server/markets";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/markets")({
	staticData: { crumb: m.markets },
	validateSearch: (search: Record<string, unknown>): { market?: string } => ({
		market: typeof search.market === "string" && search.market ? search.market : undefined,
	}),
	head: pageHead({ description: m.markets_subtitle }),
	component: MarketsPage,
});

const placeName = ({ city, country }: Place) =>
	city ? m.city_in_country({ city, country: countryName(country) }) : countryName(country);
const marketLabel = (market: Place) =>
	m.country_in_language({ country: placeName(market), language: languageName(market.language) });
const percent = METRIC_META.visibility.format;
const NONE = <span className="text-muted-foreground">—</span>;

function MarketName({ market, className }: { market: Place; className?: string }) {
	return (
		<span className={cn("inline-flex items-center gap-2 text-left", className)}>
			<CountryFlag country={market.country} />
			<span>
				{market.city ?? countryName(market.country)}
				<span className="block text-xs font-normal text-muted-foreground">
					{market.city
						? m.country_in_language({
								country: countryName(market.country),
								language: languageName(market.language),
							})
						: languageName(market.language)}
				</span>
			</span>
		</span>
	);
}

/** The rival named most, or that the brand is named at least as often as every one of them. */
function Leader({ rivals, visibility }: { rivals: CompanyRate[]; visibility: number | null }) {
	const [top] = rivals;
	if (visibility === null || !top) return NONE;
	const ahead = top.visibility > visibility;
	return (
		<span className="flex flex-wrap items-center gap-x-2 gap-y-1">
			{m.rival_at_share({ rival: top.name, share: percent(top.visibility) })}
			<Pill tone={ahead ? "negative" : "positive"}>{ahead ? m.ahead_of_you() : m.you_lead()}</Pill>
		</span>
	);
}

function MarketsTable({
	data,
	selected,
	onSelect,
}: {
	data: MarketsResponse;
	selected: string;
	onSelect: (key: string) => void;
}) {
	const { country, language } = data.brandMarket;
	return (
		<div className="overflow-x-auto rounded-lg border bg-card">
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead className="pl-4">{m.market()}</TableHead>
						<TableHead className="w-[26%] min-w-32">{m.ai_visibility()}</TableHead>
						<TableHead className="text-right">{m.position()}</TableHead>
						<TableHead className="text-right">{m.sentiment()}</TableHead>
						<TableHead>{m.leading_rival()}</TableHead>
						<TableHead className="text-right">{m.questions()}</TableHead>
						<TableHead className="pr-4 text-right">{m.answers()}</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{data.markets.map((row) => (
						<TableRow key={row.key} className={cn(row.key === selected && "bg-muted/60 hover:bg-muted/60")}>
							<TableCell className="pl-2">
								<button
									type="button"
									aria-pressed={row.key === selected}
									aria-label={m.pick_market({ market: marketLabel(row) })}
									onClick={() => onSelect(row.key)}
									className="rounded-md px-2 py-1 font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
								>
									<span className="flex items-center gap-2">
										<MarketName market={row} />
										{!row.city && row.country === country && row.language === language && (
											<Pill>{m.your_home_market()}</Pill>
										)}
									</span>
								</button>
							</TableCell>
							<TableCell>
								{row.visibility === null ? (
									<span className="text-muted-foreground">{m.no_answers_in_period()}</span>
								) : (
									<span className="flex items-center gap-3">
										<span className="w-10 font-semibold tabular-nums">{percent(row.visibility)}</span>
										<Meter value={row.visibility} marked className="w-full max-w-40 max-sm:hidden" />
										{row.answers < MIN_ANSWERS && <Pill>{m.few_answers()}</Pill>}
									</span>
								)}
							</TableCell>
							<TableCell className="text-right">
								{row.position === null ? NONE : METRIC_META.position.format(row.position)}
							</TableCell>
							<TableCell className="text-right tabular-nums">
								{row.sentiment === null ? NONE : METRIC_META.sentiment.format(row.sentiment)}
							</TableCell>
							<TableCell>
								<Leader rivals={row.rivals} visibility={row.visibility} />
							</TableCell>
							<TableCell className="text-right tabular-nums text-muted-foreground">{row.prompts}</TableCell>
							<TableCell className="pr-4 text-right text-muted-foreground">
								{row.answers.toLocaleString(getLocale())}
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	);
}

/** Every company named in one market, the brand in its place among them. */
function CompaniesInMarket({ market, brandName }: { market: MarketRow; brandName: string }) {
	const { domainFor } = useSiteIcons(useBrandId());
	const companies = [
		{ name: brandName, visibility: market.visibility ?? 0, isBrand: true },
		...market.rivals.map((rival) => ({ ...rival, isBrand: false })),
	].sort((a, b) => b.visibility - a.visibility || Number(b.isBrand) - Number(a.isBrand));
	return (
		<Section
			title={m.rivals_in_market({ market: marketLabel(market) })}
			description={m.rivals_in_market_detail()}
			flush
		>
			{market.answers === 0 ? (
				<p className="px-4 pb-4 text-sm text-muted-foreground">{m.no_answers_in_period()}</p>
			) : (
				<ol className="max-h-96 divide-y overflow-y-auto border-t">
					{companies.map((company) => (
						<li
							key={company.name}
							className="grid grid-cols-[minmax(0,1fr)_5rem_2.75rem] sm:grid-cols-[12rem_minmax(0,1fr)_2.75rem] items-center gap-3 px-4 py-2 text-sm"
						>
							<span className="flex min-w-0 items-center gap-2">
								<SiteIcon domain={domainFor(company.name)} size="xs" />
								<span className="truncate">
									{company.isBrand ? <Marked className="font-semibold">{company.name}</Marked> : company.name}
								</span>
							</span>
							<Meter value={company.visibility} marked={company.isBrand} />
							<span className="text-right font-medium tabular-nums">{percent(company.visibility)}</span>
						</li>
					))}
				</ol>
			)}
		</Section>
	);
}

function cellNote(cell: QuestionCell): string {
	if (cell.answers < MIN_ANSWERS) return m.too_few_to_tell();
	const [top] = cell.rivals;
	if (top && top.visibility > (cell.visibility ?? 0)) {
		return m.named_most_rival({ rival: top.name, share: percent(top.visibility) });
	}
	return cell.visibility ? m.you_lead() : m.nobody_named();
}

function Cell({ cell, low }: { cell?: QuestionCell; low: boolean }) {
	if (!cell) return NONE;
	return (
		<BrandPromptLink
			promptId={cell.promptId}
			className="group block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
		>
			<span
				className={cn(
					"font-semibold tabular-nums group-hover:underline",
					low && "text-negative",
					cell.answers < MIN_ANSWERS && "font-normal text-muted-foreground",
				)}
			>
				{cell.visibility === null ? m.no_answers_in_period() : percent(cell.visibility)}
			</span>
			{cell.answers > 0 && <span className="block text-xs text-muted-foreground">{cellNote(cell)}</span>}
		</BrandPromptLink>
	);
}

function verdict(question: MarketQuestion) {
	if (question.spread === null) return <Pill>{m.too_few_to_tell()}</Pill>;
	return question.differs ? <Pill tone="caution">{m.answers_differ()}</Pill> : <Pill>{m.answers_similar()}</Pill>;
}

/** The markets where the brand does worst on a question whose answer differs. */
function lowest(question: MarketQuestion): number | null {
	if (!question.differs) return null;
	const rates = question.cells.flatMap((cell) => (cell.answers >= MIN_ANSWERS ? (cell.visibility ?? []) : []));
	return Math.min(...rates);
}

function QuestionsAcrossMarkets({ data, market }: { data: MarketsResponse; market: MarketRow }) {
	const questions = data.questions.filter((question) => question.cells.some((cell) => cell.market === market.key));
	const inUse = new Set(questions.flatMap((question) => question.cells.map((cell) => cell.market)));
	// The picked market leads, so the others read as compared with it.
	const columns = data.markets
		.filter((row) => inUse.has(row.key))
		.sort((a, b) => Number(b.key === market.key) - Number(a.key === market.key));
	return (
		<Section title={m.same_question_across()} description={m.same_question_across_detail()} flush>
			{questions.length === 0 ? (
				<p className="px-4 pb-4 text-sm text-muted-foreground">
					{data.questions.length === 0
						? m.same_question_none()
						: m.same_question_none_for({ market: marketLabel(market) })}
				</p>
			) : (
				<div className="overflow-x-auto border-t">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead className="min-w-52 pl-4">{m.question()}</TableHead>
								{columns.map((column) => (
									<TableHead key={column.key} className="min-w-36 py-2">
										<MarketName market={column} />
									</TableHead>
								))}
							</TableRow>
						</TableHeader>
						<TableBody>
							{questions.map((question) => {
								const low = lowest(question);
								return (
									<TableRow key={question.id} className="align-top">
										<TableCell className="pl-4 whitespace-normal">
											<span className="block font-medium text-pretty">{question.value}</span>
											<span className="mt-1 block">{verdict(question)}</span>
										</TableCell>
										{columns.map((column) => {
											const cell = question.cells.find((entry) => entry.market === column.key);
											return (
												<TableCell key={column.key}>
													<Cell cell={cell} low={low !== null && cell?.visibility === low} />
												</TableCell>
											);
										})}
									</TableRow>
								);
							})}
						</TableBody>
					</Table>
				</div>
			)}
		</Section>
	);
}

function OneMarket({ data }: { data: MarketsResponse }) {
	const params = useBrandParams();
	return (
		<EmptyState
			title={data.markets.length === 0 ? m.no_markets_match() : m.one_market_title()}
			action={
				<Link
					to="/app/org/$org/brand/$brand/settings/prompts"
					params={params}
					className={buttonVariants({ variant: "outline" })}
				>
					{m.add_a_market()}
				</Link>
			}
		>
			{m.one_market_detail({ market: marketLabel(data.markets[0] ?? { ...data.brandMarket, city: null }) })}
		</EmptyState>
	);
}

function MarketsPage() {
	const brandId = useBrandId();
	const { model, lookback, tags } = useListFilters();
	const { data: brand } = useBrand(brandId);
	const modelParam = model === ALL_MODELS_VALUE ? undefined : model;
	const { data: promptsSummary } = usePromptsSummary(brandId, { lookback, model: modelParam });
	const { data, isLoading, isPlaceholderData, error, refetch } = useMarkets(brandId, {
		lookback,
		model: modelParam,
		tags,
	});
	const picked = Route.useSearch({ select: (search) => search.market });
	const navigate = Route.useNavigate();
	const market = data?.markets.find((row) => row.key === picked) ?? data?.markets[0];

	let content: ReactNode;
	if (isLoading) {
		content = (
			<div className="space-y-5">
				<Skeleton className="h-48 w-full" />
				<Skeleton className="h-64 w-full" />
			</div>
		);
	} else if (!data) {
		content = error && <LoadFailed onRetry={() => refetch()} />;
	} else {
		content = (
			<div
				className={cn("space-y-5 transition-opacity", isPlaceholderData && "opacity-60")}
				aria-busy={isPlaceholderData}
			>
				{data.markets.length < 2 && <OneMarket data={data} />}
				{market && (
					<>
						<MarketsTable
							data={data}
							selected={market.key}
							onSelect={(key) =>
								navigate({ search: (prev) => ({ ...prev, market: key }), replace: true, resetScroll: false })
							}
						/>
						{data.markets.length > 1 && <QuestionsAcrossMarkets data={data} market={market} />}
						<CompaniesInMarket market={market} brandName={data.brandName} />
					</>
				)}
			</div>
		);
	}

	return (
		<PageHeader
			title={m.markets()}
			subtitle={m.markets_subtitle()}
			infoContent={<p>{m.markets_info()}</p>}
			actions={<AskInCities />}
		>
			<FilterSection>
				<FilterBar
					availableTags={promptsSummary?.availableTags ?? []}
					trackedTargets={brand?.trackedTargets ?? []}
					showSearch={false}
					showModelSelector
					showLocales={false}
				/>
			</FilterSection>
			{content}
		</PageHeader>
	);
}
