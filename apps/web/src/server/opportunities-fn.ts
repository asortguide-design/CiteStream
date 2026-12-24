/**
 * Its own module so the client graph resolves only this wrapper: a server
 * function's body is stripped on the way to the browser, and the pipeline behind
 * it never has to be browser-safe.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin, requireBrandSession } from "@/lib/auth/helpers";
import { type OpportunitySource, opportunitySources } from "@/server/library-core";
import { type OpportunitiesResponse, resolveOpportunities } from "@/server/opportunities";

export const getOpportunitiesFn = createServerFn({ method: "GET" })
	.validator(z.object({ brandId: z.string(), timezone: z.string().default("UTC") }))
	.handler(async ({ data }): Promise<OpportunitiesResponse> => {
		await requireBrandSession(data.brandId);
		return await resolveOpportunities(data.brandId, data.timezone);
	});

/** For an admin who has just added to the library and doesn't want to wait for the weekly report. */
export const rewriteOpportunitiesFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string(), timezone: z.string().default("UTC") }))
	.handler(async ({ data }): Promise<OpportunitiesResponse> => {
		await requireAdmin();
		await requireBrandSession(data.brandId);
		return await resolveOpportunities(data.brandId, data.timezone, { rewrite: true });
	});

/** Which library documents the latest report rests on. Never part of the report itself, which clients can open. */
export const getOpportunitySourcesFn = createServerFn({ method: "GET" })
	.validator(z.object({ brandId: z.string() }))
	.handler(async ({ data }): Promise<Record<string, OpportunitySource[]>> => {
		await requireAdmin();
		await requireBrandSession(data.brandId);
		return opportunitySources(data.brandId);
	});
