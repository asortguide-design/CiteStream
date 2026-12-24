import { getModelMeta } from "@workspace/config/models";
import { ModelIcon } from "@workspace/ui/brand/model-icon";
import { Button } from "@workspace/ui/components/button";
import { FormError } from "@/components/act/confirm-dialog";
import { AddToBoard } from "@/components/add-to-board";
import { BrandPromptLink } from "@/components/brand-prompt-link";
import { formatDay } from "@/components/trust/format";
import { useReviewFindings } from "@/hooks/use-facts";
import type { FindingGroup, FindingStatus } from "@/lib/fact-check";
import { getModelDisplayName } from "@/lib/utils";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { FactFindingView } from "@/server/fact-check";

const SHOWN_ANSWERS = 8;

const listOf = (names: string[]) => new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(names);

function ClaimQuote({ finding }: { finding: FactFindingView }) {
	const { before, claim, after } = finding.context;
	return (
		<blockquote className="text-sm text-pretty wrap-anywhere text-muted-foreground">
			{before}
			<mark className="rounded-sm bg-negative-soft px-0.5 font-medium text-negative">{claim}</mark>
			{after}
		</blockquote>
	);
}

function Review({ group }: { group: FindingGroup<FactFindingView> }) {
	const { mutate: review, isPending, error, variables } = useReviewFindings();
	const errorMessage = useWriteErrorMessage();
	const [latest] = group.findings;
	const set = (status: FindingStatus) => review({ findingIds: group.findings.map((finding) => finding.id), status });
	const name = { claim: latest.context.claim };

	return (
		<div className="space-y-2">
			<div className="flex flex-wrap items-center gap-2">
				{group.status === "open" ? (
					<>
						<Button
							size="sm"
							disabled={isPending}
							aria-label={m.confirm_wrong_named(name)}
							onClick={() => set("confirmed")}
						>
							{m.its_wrong()}
						</Button>
						<Button
							size="sm"
							variant="outline"
							disabled={isPending}
							aria-label={m.dismiss_claim_named(name)}
							onClick={() => set("dismissed")}
						>
							{m.not_a_problem()}
						</Button>
					</>
				) : (
					<Button size="sm" variant="outline" disabled={isPending} onClick={() => set("open")}>
						{m.move_back_to_review()}
					</Button>
				)}
				{group.status !== "dismissed" && (
					<AddToBoard
						item={{
							title: m.correct_claim_about({ topic: latest.topic }),
							detail: [
								m.ai_says_claim({ claim: latest.context.claim }),
								m.fact_is({ statement: latest.statement }),
								latest.sourceUrl ?? "",
								m.how_to_correct_ai(),
							]
								.filter(Boolean)
								.join("\n\n"),
							category: "accuracy",
							source: "fact-check",
							sourceKey: `fact-check:${group.key}`.slice(0, 900),
							priority: group.findings.length > 1 ? "high" : "medium",
							promptIds: group.promptIds,
						}}
					/>
				)}
			</div>
			<FormError message={error && errorMessage(error, m.couldnt_save_review())} />
			<span role="status" className="sr-only">
				{variables && !isPending && !error ? m.review_saved() : ""}
			</span>
		</div>
	);
}

export function FindingRow({ group }: { group: FindingGroup<FactFindingView> }) {
	const [latest] = group.findings;
	return (
		<li className="space-y-3 px-4 py-4">
			<div className="grid gap-x-8 gap-y-3 md:grid-cols-2">
				<div className="min-w-0">
					<h3 className="mb-1 text-sm font-medium">{m.what_ai_said()}</h3>
					<ClaimQuote finding={latest} />
				</div>
				<div className="min-w-0">
					<h3 className="mb-1 text-sm font-medium">{m.your_fact()}</h3>
					<p className="text-sm text-pretty">
						<span className="text-muted-foreground">{latest.topic}: </span>
						{latest.statement}
					</p>
					{latest.sourceUrl && (
						<a
							href={latest.sourceUrl}
							target="_blank"
							rel="noopener noreferrer"
							className="mt-0.5 inline-block text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
						>
							{m.source_page()}
						</a>
					)}
				</div>
			</div>
			<p className="max-w-[75ch] text-sm text-pretty">{latest.explanation}</p>
			<details className="group text-sm">
				<summary className="flex w-fit cursor-pointer items-center gap-2 rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
					<span className="flex gap-1">
						{group.models.map((model) => (
							<ModelIcon key={model} iconId={getModelMeta(model).iconId} className="size-3.5" />
						))}
					</span>
					<span className="underline decoration-dotted underline-offset-4">
						{m.said_in_count_answers({
							count: group.findings.length,
							models: listOf(group.models.map(getModelDisplayName)),
							date: formatDay(latest.answeredAt),
						})}
					</span>
				</summary>
				<ul className="mt-2 divide-y border-y">
					{group.findings.slice(0, SHOWN_ANSWERS).map((finding) => (
						<li key={finding.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
							<BrandPromptLink
								promptId={finding.promptId}
								className="min-w-0 flex-1 basis-64 text-pretty hover:underline"
							>
								{finding.question}
							</BrandPromptLink>
							<span className="text-muted-foreground">
								{getModelDisplayName(finding.model)}, {formatDay(finding.answeredAt)}
							</span>
						</li>
					))}
					{group.findings.length > SHOWN_ANSWERS && (
						<li className="py-2 text-muted-foreground">
							{m.and_count_more({ count: group.findings.length - SHOWN_ANSWERS })}
						</li>
					)}
				</ul>
			</details>
			<Review group={group} />
		</li>
	);
}
