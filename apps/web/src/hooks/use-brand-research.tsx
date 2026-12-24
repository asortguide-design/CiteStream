import type { OnboardingSuggestion } from "@workspace/lib/onboarding";
import { useEffect, useState } from "react";
import { usePolledBrandJob } from "@/hooks/use-polled-brand-job";
import { m } from "@/paraglide/messages";
import { cancelAnalyzeBrandFn, getAnalyzeBrandStatusFn, startAnalyzeBrandFn } from "@/server/onboarding";

/** A running worker takes a job within a couple of seconds. */
const WAITING_TOO_LONG_SECONDS = 20;

const TIMED_OUT = "timed-out";

export type ResearchFailure = { kind: "no-worker" } | { kind: "too-slow" } | { kind: "failed"; message: string };

/**
 * Researches the brand in the background, and tells apart "still working" from
 * "nobody has picked this up", which otherwise look the same until the time limit.
 */
export function useBrandResearch(
	brand: { id: string; name: string; website: string } | undefined,
	onDone: (suggestion: OnboardingSuggestion) => void,
) {
	const [failure, setFailure] = useState<ResearchFailure | null>(null);
	const [waiting, setWaiting] = useState(true);
	const [seconds, setSeconds] = useState(0);

	const job = usePolledBrandJob<{ status: "done"; suggestion: OnboardingSuggestion }>({
		queryKey: ["analyze-brand", brand?.id],
		start: () => {
			if (!brand) throw new Error(m.brand_not_loaded());
			return startAnalyzeBrandFn({ data: { brandId: brand.id, website: brand.website, brandName: brand.name } });
		},
		poll: async () => {
			const status = await getAnalyzeBrandStatusFn({ data: { brandId: brand?.id ?? "" } });
			setWaiting(status.status === "pending" && status.waiting);
			return status;
		},
		cancel: () => cancelAnalyzeBrandFn({ data: { brandId: brand?.id ?? "" } }),
		onDone: ({ suggestion }) => onDone(suggestion),
		onError: (message) => {
			if (message !== TIMED_OUT) setFailure({ kind: "failed", message });
			else setFailure({ kind: waiting ? "no-worker" : "too-slow" });
		},
		startErrorFallback: m.analysis_failed(),
		timeoutMessage: TIMED_OUT,
	});

	const { running } = job;
	useEffect(() => {
		if (!running) return;
		const started = Date.now();
		setSeconds(0);
		const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
		return () => window.clearInterval(timer);
	}, [running]);

	return {
		running,
		seconds,
		failure,
		/** Nothing has taken the job for so long that nothing is likely to. */
		noWorker: running ? waiting && seconds >= WAITING_TOO_LONG_SECONDS : failure?.kind === "no-worker",
		run: () => {
			setFailure(null);
			setWaiting(true);
			job.run();
		},
		cancel: job.cancel,
	};
}
