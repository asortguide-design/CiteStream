import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { recordActivity } from "@/server/activity";
import { auditBrandSite, listSiteAudits } from "@/server/site-health";

const input = z.object({ brandId: z.string() });

export const getSiteAuditsFn = createServerFn({ method: "GET" })
	.validator(input)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return listSiteAudits(data.brandId);
	});

export const checkSiteFn = createServerFn({ method: "POST" })
	.validator(input)
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const audit = await auditBrandSite(data.brandId);
		await recordActivity(session, { brandId: data.brandId, kind: "site.audited", subject: audit.url });
		return audit;
	});
