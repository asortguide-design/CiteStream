import type { CheckResult } from "@workspace/lib/brand-check/types";
import { checkScore } from "@workspace/lib/brand-check/types";
import { renderCheckCard } from "@workspace/og/check-card";
import { OG_FONTS } from "@workspace/og/fonts";
import { renderOgPng } from "@workspace/og/rasterize";
import { OG_HEIGHT, OG_WIDTH } from "@workspace/og/render";
import { checkHeadline, checkSubject } from "@/lib/brand-check";
import { m } from "@/paraglide/messages";

/** A finished check as a PNG, under the name of whoever shows it. */
export async function checkPicture(result: CheckResult, { name, footer }: { name: string; footer: string }) {
	const score = checkScore(result);
	return renderOgPng(
		renderCheckCard({
			appName: name,
			headline: checkHeadline(result),
			subject: checkSubject(result),
			sides: [
				{ name: result.brand, count: score.brand, isBrand: true },
				...(result.rival ? [{ name: result.rival, count: score.rival, isBrand: false }] : []),
			],
			total: score.total,
			countLabel: (count) => m.check_answers_count({ count, total: score.total }),
			footer,
		}),
		{ width: OG_WIDTH, height: OG_HEIGHT, fonts: OG_FONTS },
	);
}
