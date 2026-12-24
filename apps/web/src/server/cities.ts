import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { MAX_CITIES, MAX_CITY_LENGTH } from "@/lib/city-variants";
import { recordActivity } from "@/server/activity";
import { trackCities } from "@/server/cities-core";
import { nameList } from "@/server/name-list";

export const trackCitiesFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			brandId: z.string(),
			promptIds: z.array(z.uuid()).min(1).max(100),
			cities: z.array(z.string().trim().min(1).max(MAX_CITY_LENGTH)).min(1).max(MAX_CITIES),
			inWording: z.boolean(),
		}),
	)
	.handler(async ({ data: { brandId, ...input } }) => {
		const session = await requireBrandSession(brandId);
		const added = await trackCities(brandId, input);
		if (added.length > 0) {
			await recordActivity(session, { brandId, kind: "prompts.updated", subject: nameList(input.cities) });
		}
		return { added: added.length };
	});
