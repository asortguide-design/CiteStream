/**
 * The free AI Check's way in. No sign-in is asked for, so everything here assumes a stranger:
 * the input is cleaned, a bot check runs when one is set up, and both limits apply before any AI is paid for.
 */
import { createHmac } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { parseCheckInput } from "@workspace/lib/brand-check/input";
import { dailyCheckLimit, failCheck, openCheck, startCheck } from "@workspace/lib/brand-check/store";
import { BRAND_CHECK_JOB_OPTIONS, BRAND_CHECK_QUEUE } from "@workspace/lib/queues/check-jobs";
import { z } from "zod";
import { getBoss } from "@/lib/boss-client";

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** The first address is the visitor's; the host (Vercel) writes this header itself. */
function visitorAddress(headers: Headers): string {
	return headers.get("x-forwarded-for")?.split(",")[0].trim() || headers.get("x-real-ip") || "unknown";
}

/** Changes every day and can't be turned back into an address without the site's secret. */
function visitorKey(address: string): string {
	const day = new Date().toISOString().slice(0, 10);
	return createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "")
		.update(`${day}|${address}`)
		.digest("hex")
		.slice(0, 32);
}

async function passesBotCheck(token: string | undefined, address: string): Promise<boolean> {
	const secret = process.env.DEPLOYMENT_MODE === "cloud" ? process.env.TURNSTILE_SECRET_KEY : undefined;
	if (!secret) return true;
	if (!token) return false;
	try {
		const response = await fetch(TURNSTILE_VERIFY_URL, {
			method: "POST",
			body: new URLSearchParams({ secret, response: token, remoteip: address }),
			signal: AbortSignal.timeout(8000),
		});
		return ((await response.json()) as { success?: boolean }).success === true;
	} catch (error) {
		console.error("[brand-check] the bot check could not be verified", error);
		return false;
	}
}

export const startBrandCheckFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			website: z.string().max(300),
			city: z.string().max(100).optional(),
			rival: z.string().max(300).optional(),
			captcha: z.string().max(4096).optional(),
		}),
	)
	.handler(async ({ data }) => {
		const limit = dailyCheckLimit();
		if (limit === 0) return { problem: "could_not_start" as const };
		const parsed = parseCheckInput(data);
		if (!parsed.ok) return { problem: parsed.problem };

		const address = visitorAddress(getRequestHeaders());
		if (!(await passesBotCheck(data.captcha, address))) return { problem: "bot" as const };

		const check = await startCheck(parsed.input, visitorKey(address), limit);
		if (check.status === "visitor_limit" || check.status === "site_limit") return { problem: check.status };
		if (check.status === "started") {
			try {
				const boss = await getBoss();
				await boss.send(BRAND_CHECK_QUEUE, { checkId: check.id }, BRAND_CHECK_JOB_OPTIONS);
			} catch (error) {
				console.error("[brand-check] could not hand the check to the worker", error);
				await failCheck(check.id);
				return { problem: "could_not_start" as const };
			}
		}
		return { token: check.token };
	});

export const openBrandCheckFn = createServerFn({ method: "GET" })
	.validator(z.object({ token: z.string() }))
	.handler(({ data }) => openCheck(data.token));
