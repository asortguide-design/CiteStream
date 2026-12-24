import { runBrandCheck } from "@workspace/lib/brand-check/run";
import { claimCheck, failCheck, finishCheck } from "@workspace/lib/brand-check/store";
import type { BrandCheckData } from "@workspace/lib/queues/check-jobs";
import type { Job } from "pg-boss";
import { mentionAnalyzer } from "../mention-judge";

/** Runs a free AI Check that the public page asked for. The page keeps looking at the row until it is done. */
export async function brandCheckJob(jobs: Job<BrandCheckData>[]): Promise<void> {
	for (const { data } of jobs) {
		const input = await claimCheck(data.checkId);
		if (!input) continue;
		try {
			await finishCheck(data.checkId, await runBrandCheck(input, mentionAnalyzer()));
		} catch (error) {
			await failCheck(data.checkId);
			throw error;
		}
	}
}
