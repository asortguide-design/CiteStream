import { Link } from "@tanstack/react-router";
import { Skeleton } from "@workspace/ui/components/skeleton";
import type { ReactNode } from "react";
import { Marked } from "@/components/kit";
import { RichMessage } from "@/components/rich-message";
import { useBrandParams } from "@/hooks/use-route-params";
import { type OverviewHeadline, overviewHeadline } from "@/lib/overview-headline";
import { m } from "@/paraglide/messages";
import type { DashboardSummaryResponse } from "@/server/dashboard";

const tags = { brand: (children: ReactNode) => <Marked>{children}</Marked> };

function NamedIn({ headline }: { headline: OverviewHeadline }) {
	const { brand, percent, trend, points, days } = headline;
	if (percent === null) return <RichMessage message={m.overview_no_answers} inputs={{ brand }} tags={tags} />;
	if (percent === 0 && trend !== "down") {
		return <RichMessage message={m.overview_never_named} inputs={{ brand }} tags={tags} />;
	}
	const shown = { brand, percent: `${percent}%`, days };
	if (trend === "up") {
		return <RichMessage message={m.overview_named_up} inputs={{ ...shown, count: points }} tags={tags} />;
	}
	if (trend === "down") {
		return <RichMessage message={m.overview_named_down} inputs={{ ...shown, count: points }} tags={tags} />;
	}
	if (trend === "level") return <RichMessage message={m.overview_named_level} inputs={shown} tags={tags} />;
	return <RichMessage message={m.overview_named_plain} inputs={shown} tags={tags} />;
}

function RivalStanding({ headline }: { headline: OverviewHeadline }) {
	const params = useBrandParams();
	if (!headline.hasRivals) {
		return (
			<Link
				to="/app/org/$org/brand/$brand/settings/competitors"
				params={params}
				className="underline decoration-border underline-offset-4 hover:decoration-foreground"
			>
				{m.add_rivals_to_compare()}
			</Link>
		);
	}
	if (!headline.rival) return m.no_rival_ahead();
	return m.rival_ahead_questions({ rival: headline.rival.name, count: headline.rival.questions });
}

/** The page's answer in one plain sentence, from the same figures as the rest of the page. */
export function Headline({ summary, narrowed }: { summary?: DashboardSummaryResponse; narrowed: boolean }) {
	if (!summary) return <Skeleton className="h-9 w-full max-w-3xl" />;
	const headline = overviewHeadline(summary);
	const answered = headline.percent !== null;
	const caveats = [
		answered && headline.early && m.early_reading({ count: summary.totalRuns }),
		answered && narrowed && m.with_these_filters(),
	].filter(Boolean);
	return (
		<div>
			<p className="text-[1.375rem] leading-snug font-semibold tracking-tight text-balance sm:text-2xl">
				<NamedIn headline={headline} />
			</p>
			{answered && !headline.early && (
				<p className="mt-1 text-lg">
					<RivalStanding headline={headline} />
				</p>
			)}
			{caveats.length > 0 && <p className="mt-1.5 text-sm text-muted-foreground">{caveats.join(" ")}</p>}
		</div>
	);
}
