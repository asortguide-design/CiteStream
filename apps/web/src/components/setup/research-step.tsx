import { Button } from "@workspace/ui/components/button";
import { Spinner } from "@workspace/ui/components/spinner";
import { RichMessage } from "@/components/rich-message";
import { WriteErrorMessage } from "@/components/write-error-message";
import type { ResearchFailure, useBrandResearch } from "@/hooks/use-brand-research";
import { m } from "@/paraglide/messages";

type Research = ReturnType<typeof useBrandResearch>;

const elapsed = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

function NoWorker() {
	return (
		<div role="status" className="rounded-md bg-caution-soft px-4 py-3 text-sm text-pretty">
			<p className="font-semibold">{m.nobody_took_the_research()}</p>
			<p className="mt-1">{m.nobody_took_the_research_detail()}</p>
		</div>
	);
}

function Failure({ failure }: { failure: ResearchFailure }) {
	if (failure.kind === "no-worker") return <NoWorker />;
	return (
		<div role="alert" className="rounded-md bg-negative-soft px-4 py-3 text-sm text-pretty">
			<p className="font-semibold text-negative">{m.research_didnt_finish()}</p>
			<p className="mt-1 break-words">
				{failure.kind === "too-slow" ? m.research_took_too_long() : <WriteErrorMessage message={failure.message} />}{" "}
				{m.nothing_was_lost()}
			</p>
		</div>
	);
}

function Running({ research, onByHand }: { research: Research; onByHand: () => void }) {
	return (
		<div className="space-y-4">
			<p role="status" className="flex items-center gap-2 text-sm font-medium">
				<Spinner /> {m.researching_your_brand()}
				<span aria-hidden="true" className="font-normal text-muted-foreground tabular-nums">
					{elapsed(research.seconds)}
				</span>
			</p>
			{research.noWorker && <NoWorker />}
			<div className="flex flex-wrap gap-2">
				<Button variant={research.noWorker ? "default" : "outline"} onClick={onByHand}>
					{m.fill_in_by_hand()}
				</Button>
				<Button variant="ghost" onClick={research.cancel}>
					{m.cancel()}
				</Button>
			</div>
		</div>
	);
}

export function ResearchStep({
	website,
	research,
	onByHand,
}: {
	website: string;
	research: Research;
	onByHand: () => void;
}) {
	return (
		<div className="space-y-5">
			<p className="max-w-[62ch] text-sm text-pretty">
				<RichMessage
					message={m.we_can_research}
					inputs={{ website }}
					tags={{ website: (children) => <strong className="font-semibold">{children}</strong> }}
				/>
			</p>
			{research.running ? (
				<Running research={research} onByHand={onByHand} />
			) : (
				<>
					{research.failure && <Failure failure={research.failure} />}
					<div className="flex flex-wrap gap-2">
						<Button variant={research.failure ? "outline" : "default"} onClick={research.run} className="max-sm:flex-1">
							{research.failure ? m.try_again() : m.research_for_me()}
						</Button>
						<Button variant={research.failure ? "default" : "outline"} onClick={onByHand} className="max-sm:flex-1">
							{m.fill_in_by_hand()}
						</Button>
					</div>
				</>
			)}
		</div>
	);
}
