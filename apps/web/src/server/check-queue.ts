import { failCheck } from "@workspace/lib/brand-check/store";
import { BRAND_CHECK_JOB_OPTIONS, BRAND_CHECK_QUEUE } from "@workspace/lib/queues/check-jobs";
import { getBoss } from "@/lib/boss-client";

/** Hands a check to the worker. False when that failed, and then the check is marked as failed too. */
export async function queueCheck(checkId: string): Promise<boolean> {
	try {
		const boss = await getBoss();
		await boss.send(BRAND_CHECK_QUEUE, { checkId }, BRAND_CHECK_JOB_OPTIONS);
		return true;
	} catch (error) {
		console.error("[brand-check] could not hand the check to the worker", error);
		await failCheck(checkId);
		return false;
	}
}
