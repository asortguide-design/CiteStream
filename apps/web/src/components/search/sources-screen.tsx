import { Link } from "@tanstack/react-router";
import { BACKLINKS_MONTHLY_MINIMUM_USD, CHECK_COST_USD } from "@workspace/lib/search-data/types";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Switch } from "@workspace/ui/components/switch";
import { type ReactNode, useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { LoadFailed, Section } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/prove/confirm-dialog";
import { ConsoleConnectDialog } from "@/components/search/console-connect-dialog";
import { useBrandParams } from "@/hooks/use-route-params";
import { useSearchSources, useSourceWrites } from "@/hooks/use-search-data";
import { formatMoney } from "@/lib/money";
import type { SearchProvider } from "@/lib/search-data";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { SearchSources } from "@/server/search-settings";

const dollars = (value: number) => formatMoney(value, "USD");

function Source({
	name,
	blurb,
	gives,
	on,
	onTurn,
	children,
}: {
	name: string;
	blurb: string;
	gives: string[];
	on: boolean;
	onTurn: (on: boolean) => void;
	children: ReactNode;
}) {
	return (
		<Section
			title={
				<span className="flex items-center gap-2.5">
					<Switch aria-label={name} checked={on} onCheckedChange={onTurn} />
					{name}
				</span>
			}
			description={blurb}
		>
			<ul className="list-disc space-y-1.5 pl-4 text-sm text-pretty marker:text-muted-foreground">
				{gives.map((line) => (
					<li key={line}>{line}</li>
				))}
			</ul>
			<div className="mt-4 space-y-3 border-t pt-4 text-sm text-pretty">{children}</div>
		</Section>
	);
}

function ConsoleConnection({ sources }: { sources: SearchSources }) {
	const [dialog, setDialog] = useState<"connect" | "disconnect" | null>(null);
	const { disconnect } = useSourceWrites();
	const params = useBrandParams();
	const { console: connection, canConnect } = sources;
	return (
		<>
			{connection ? (
				<>
					<p className="font-medium break-words">
						{m.console_connected({ property: connection.propertyUrl.replace("sc-domain:", "") })}
						<span className="block text-xs font-normal break-all text-muted-foreground">{connection.accountEmail}</span>
					</p>
					<div className="flex flex-wrap gap-2">
						<Link
							to="/app/org/$org/brand/$brand/keywords"
							params={params}
							search={{ from: "search_console" }}
							className={buttonVariants({ size: "sm" })}
						>
							{m.see_keywords()}
						</Link>
						<Button variant="ghost" size="sm" onClick={() => setDialog("disconnect")}>
							{m.disconnect()}
						</Button>
					</div>
				</>
			) : (
				<>
					<p className="text-muted-foreground">
						{canConnect ? m.console_not_connected_yet() : m.encryption_key_needed()}
					</p>
					<Button size="sm" onClick={() => setDialog("connect")} disabled={!canConnect}>
						{m.connect_search_console()}
					</Button>
				</>
			)}
			<ConsoleConnectDialog open={dialog === "connect"} onOpenChange={() => setDialog(null)} />
			<ConfirmDialog
				open={dialog === "disconnect"}
				onOpenChange={() => setDialog(null)}
				title={m.disconnect_search_console()}
				description={m.disconnect_search_console_detail()}
				confirmLabel={m.disconnect()}
				onConfirm={() => disconnect.mutateAsync()}
			/>
		</>
	);
}

function Sources({ sources }: { sources: SearchSources }) {
	const { turn } = useSourceWrites();
	const errorMessage = useWriteErrorMessage();
	// The switch moves at once; the saved state takes over when it arrives.
	const isOn = (provider: SearchProvider) =>
		turn.isPending && turn.variables.provider === provider ? turn.variables.on : sources.on[provider];
	const [consoleOn, dataForSeoOn] = [isOn("search_console"), isOn("dataforseo")];
	return (
		<div className="space-y-5">
			<FormError message={turn.error && errorMessage(turn.error, m.that_didnt_work())} />
			{consoleOn === dataForSeoOn && (
				<p role="status" className="max-w-[75ch] text-sm text-pretty">
					{consoleOn ? m.both_sources_on() : m.no_source_on_detail()}
				</p>
			)}
			<div className="grid items-start gap-5 lg:grid-cols-2">
				<Source
					name={m.google_search_console()}
					blurb={m.console_blurb()}
					gives={[
						m.console_gives_ai_overviews(),
						m.console_gives_keywords(),
						m.console_gives_backlinks(),
						m.console_gives_rivals(),
					]}
					on={consoleOn}
					onTurn={(on) => turn.mutate({ provider: "search_console", on })}
				>
					<ConsoleConnection sources={sources} />
				</Source>
				<Source
					name={m.source_dataforseo()}
					blurb={m.dataforseo_blurb()}
					gives={[
						m.dataforseo_gives_ai_overviews(),
						m.dataforseo_gives_keywords(),
						m.dataforseo_gives_backlinks(),
						m.dataforseo_costs({
							keywords: dollars(CHECK_COST_USD.keywords + CHECK_COST_USD.keywordHistory),
							backlinks: dollars(CHECK_COST_USD.backlinks),
							minimum: `$${BACKLINKS_MONTHLY_MINIMUM_USD}`,
						}),
					]}
					on={dataForSeoOn}
					onTurn={(on) => turn.mutate({ provider: "dataforseo", on })}
				>
					<p className={sources.hasDataForSeoLogin ? "font-medium" : "text-muted-foreground"}>
						{sources.hasDataForSeoLogin ? m.dataforseo_login_ready() : m.dataforseo_login_missing()}
					</p>
				</Source>
			</div>
		</div>
	);
}

export function SourcesScreen() {
	const { data, isError, refetch } = useSearchSources();
	return (
		<PageHeader title={m.data_sources()} subtitle={m.data_sources_subtitle()}>
			{data ? (
				<Sources sources={data} />
			) : isError ? (
				<LoadFailed onRetry={() => refetch()} />
			) : (
				<Skeleton className="h-72" aria-busy="true" />
			)}
		</PageHeader>
	);
}
