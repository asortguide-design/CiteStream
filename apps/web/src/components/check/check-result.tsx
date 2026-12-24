import { Link } from "@tanstack/react-router";
import { getModelMeta } from "@workspace/config/models";
import { type CheckResult, checkScore, tally } from "@workspace/lib/brand-check/types";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useEffect, useState } from "react";
import { Marked } from "@/components/kit";
import { useAppName } from "@/hooks/use-app-name";
import { useLooseRouteContext } from "@/hooks/use-route-context";
import { checkHeadline, checkSubject, shareLinks } from "@/lib/brand-check";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

const MOST_LISTED = 8;

/** One box per answer, filled when that side was named. */
function Side({ name, count, total, isBrand }: { name: string; count: number; total: number; isBrand?: boolean }) {
	return (
		<div className="grid items-center gap-x-6 gap-y-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto_7.5rem]">
			<dt className="min-w-0 truncate text-lg font-semibold">{isBrand ? <Marked>{name}</Marked> : name}</dt>
			<dd className="contents">
				<span className="flex gap-1.5" aria-hidden="true">
					{Array.from({ length: total }, (_, index) => `box-${index}`).map((box, index) => (
						<span
							key={box}
							className={cn(
								"size-8 rounded border-2",
								index < count && (isBrand ? "border-foreground bg-marker" : "border-foreground bg-foreground"),
							)}
						/>
					))}
				</span>
				<span className="text-sm text-muted-foreground tabular-nums sm:text-right">
					{m.check_answers_count({ count, total })}
				</span>
			</dd>
		</div>
	);
}

/** A page's picture with ways to pass its link on. `path` and `picture` are both on this site. */
export function ShareResult({ path, picture, headline }: { path: string; picture: string; headline: string }) {
	const url = `${useLooseRouteContext().clientConfig?.branding.url.replace(/\/$/, "") ?? ""}${path}`;
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 2000);
		return () => clearTimeout(timer);
	}, [copied]);

	return (
		<section className="grid gap-6 rounded-lg bg-muted p-5 sm:p-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:items-center">
			<img
				src={picture}
				alt={m.check_card_alt()}
				width={1200}
				height={630}
				className="h-auto w-full rounded-md border bg-background"
			/>
			<div>
				<h2 className="text-lg font-semibold">{m.check_share_title()}</h2>
				<div className="mt-4 flex flex-wrap gap-2">
					<Button
						onClick={async () => {
							await navigator.clipboard.writeText(url);
							setCopied(true);
						}}
					>
						{copied ? m.check_link_copied() : m.check_copy_link()}
					</Button>
					<a href={picture} download="ai-check.png" className={buttonVariants({ variant: "outline" })}>
						{m.check_download_card()}
					</a>
				</div>
				<div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
					{shareLinks(url, headline).map(({ place, href }) => (
						<a
							key={place}
							href={href}
							target="_blank"
							rel="noopener noreferrer"
							className="font-medium underline underline-offset-4"
						>
							{m.check_share_on({ place })}
						</a>
					))}
				</div>
			</div>
		</section>
	);
}

export function Counted({
	title,
	note,
	rows,
	none,
}: {
	title: string;
	note?: string;
	rows: { name: string; count: number }[];
	none: string;
}) {
	return (
		<section>
			<h2 className="text-lg font-semibold">{title}</h2>
			{note && rows.length > 0 && <p className="text-sm text-muted-foreground">{note}</p>}
			{rows.length === 0 ? (
				<p className="mt-3 text-sm text-muted-foreground">{none}</p>
			) : (
				<ul className="mt-3 divide-y border-y text-sm">
					{rows.map((row) => (
						<li key={row.name} className="flex justify-between gap-4 py-2">
							<span className="min-w-0 truncate">{row.name}</span>
							<span className="font-mono text-muted-foreground tabular-nums">{row.count}</span>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

/** The headline and the count for each side. */
export function CheckSummary({ result, checkedAt }: { result: CheckResult; checkedAt: string }) {
	const score = checkScore(result);
	// UTC on the server and in the browser alike, so both write the same day.
	const date = new Date(checkedAt).toLocaleDateString(getLocale(), { dateStyle: "long", timeZone: "UTC" });
	return (
		<header>
			<p className="text-muted-foreground">
				{getModelMeta(result.model).label} · {checkSubject(result)}
			</p>
			<h1 className="mt-2 text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">
				{checkHeadline(result)}
			</h1>
			<dl className="mt-7 divide-y border-y">
				<Side name={result.brand} count={score.brand} total={score.total} isBrand />
				{result.rival && <Side name={result.rival} count={score.rival} total={score.total} />}
			</dl>
			<p className="mt-3 text-sm text-muted-foreground">{m.check_asked_line({ total: score.total, date })}</p>
		</header>
	);
}

/** Every question with who was named, then the other companies and the sites used. */
export function CheckDetails({ result }: { result: CheckResult }) {
	const others = tally(
		result.answers.map((answer) => answer.named.filter((entry) => entry.toLowerCase() !== result.rival?.toLowerCase())),
		MOST_LISTED,
	);
	return (
		<>
			<section>
				<h2 className="text-lg font-semibold">{m.check_questions_title()}</h2>
				<ol className="mt-3 divide-y border-y">
					{result.answers.map((answer, index) => {
						const companies: ReactNode[] = [
							...(answer.brandNamed ? [<Marked key="brand">{result.brand}</Marked>] : []),
							...(answer.rivalNamed && result.rival ? [<strong key="rival">{result.rival}</strong>] : []),
							...answer.named
								.filter((entry) => entry.toLowerCase() !== result.rival?.toLowerCase())
								.map((entry) => <span key={entry}>{entry}</span>),
						];
						return (
							<li key={answer.question} className="flex gap-4 py-4">
								<span className="pt-0.5 font-mono text-sm text-muted-foreground">[{index + 1}]</span>
								<div className="min-w-0">
									<p className="font-medium text-pretty">{answer.question}</p>
									<p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
										{companies.length > 0 ? (
											companies
										) : (
											<span className="text-muted-foreground">{m.check_named_nobody()}</span>
										)}
									</p>
								</div>
							</li>
						);
					})}
				</ol>
			</section>

			<div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
				<Counted title={m.check_named_most_title()} rows={others} none={m.check_named_most_none()} />
				<Counted
					title={m.check_sources_title()}
					note={m.check_sources_body()}
					rows={tally(
						result.answers.map((answer) => answer.sources),
						MOST_LISTED,
					)}
					none={m.check_sources_none()}
				/>
			</div>
		</>
	);
}

export function CheckResultView({
	token,
	result,
	checkedAt,
}: {
	token: string;
	result: CheckResult;
	checkedAt: string;
}) {
	const name = useAppName();
	const canRegister = useLooseRouteContext().clientConfig?.canRegister;
	return (
		<div className="space-y-12">
			<CheckSummary result={result} checkedAt={checkedAt} />
			<ShareResult path={`/check/${token}`} picture={`/api/og/check/${token}`} headline={checkHeadline(result)} />
			<CheckDetails result={result} />
			<section className="rounded-lg bg-rail p-6 text-rail-foreground sm:p-8">
				<h2 className="text-2xl font-bold tracking-tight">{m.check_snapshot_title()}</h2>
				<p className="mt-2 max-w-[60ch] text-pretty text-rail-muted">{m.check_snapshot_body({ name })}</p>
				<div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
					{canRegister && (
						<Link
							to="/auth/register"
							search={{ ref: "check" }}
							className={cn(buttonVariants({ size: "lg" }), "bg-marker text-marker-foreground hover:bg-marker/90")}
						>
							{m.check_start_tracking()}
						</Link>
					)}
					<Link to="/check" className="font-medium underline underline-offset-4">
						{m.check_another()}
					</Link>
				</div>
			</section>
		</div>
	);
}
