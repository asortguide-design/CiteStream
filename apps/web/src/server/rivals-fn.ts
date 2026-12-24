import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { getRivals } from "@/server/rivals";

export const getRivalsFn = createServerFn({ method: "GET" })
	.validator(z.object({ brandId: z.string(), timezone: z.string().default("UTC") }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getRivals(data.brandId, data.timezone);
	});
