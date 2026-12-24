import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders, setResponseHeader } from "@tanstack/react-start/server";
import { getDeployment } from "@workspace/deployment";
import type { ReportLook } from "@workspace/lib/agency/look";
import { lookOfBrand } from "@workspace/lib/agency/store";
import { db } from "@workspace/lib/db/db";
import { sharedReports, user } from "@workspace/lib/db/schema";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getAuthSession, requireBrandAccess, requireBrandSession } from "@/lib/auth/helpers";
import { periodDays, REPORT_SECTIONS, type ReportSnapshot, reportSnapshotSchema } from "@/lib/report-snapshot";
import { calendarDayInTimezone, resolveTimezone } from "@/lib/timezone-utils";
import { m } from "@/paraglide/messages";
import { recordActivity } from "@/server/activity";
import {
	buildReport,
	countReportView,
	isLinkPreview,
	newReportToken,
	openSharedReport,
	type ReportRequest,
} from "@/server/shared-reports-core";

const MAX_PERIOD_DAYS = 366;
const EXPIRY_DAYS = [7, 30, 90] as const;

const requestSchema = z.object({
	brandId: z.string(),
	title: z.string().trim().min(1).max(120),
	note: z.string().trim().max(2000).default(""),
	from: z.iso.date(),
	to: z.iso.date(),
	timezone: z.string().default("UTC"),
	sections: z.array(z.enum(REPORT_SECTIONS)),
});

function reportRequest(data: z.infer<typeof requestSchema>): ReportRequest {
	const timezone = resolveTimezone(data.timezone);
	if (data.from > data.to) throw new Error(m.start_after_end());
	if (data.to > calendarDayInTimezone(timezone)) throw new Error(m.date_in_the_future());
	if (periodDays(data.from, data.to) > MAX_PERIOD_DAYS) throw new Error(m.period_too_long());
	return { ...data, timezone };
}

export const previewReportFn = createServerFn({ method: "GET" })
	.validator(requestSchema)
	.handler(async ({ data }): Promise<ReportSnapshot> => {
		await requireBrandSession(data.brandId);
		return buildReport(reportRequest(data));
	});

export const listSharedReportsFn = createServerFn({ method: "GET" })
	.validator(z.object({ brandId: z.string() }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		const rows = await db
			.select({
				id: sharedReports.id,
				token: sharedReports.token,
				title: sharedReports.title,
				snapshot: sharedReports.snapshot,
				createdBy: user.name,
				createdAt: sharedReports.createdAt,
				expiresAt: sharedReports.expiresAt,
				revokedAt: sharedReports.revokedAt,
				views: sharedReports.views,
			})
			.from(sharedReports)
			.leftJoin(user, eq(user.id, sharedReports.createdBy))
			.where(eq(sharedReports.brandId, data.brandId))
			.orderBy(desc(sharedReports.createdAt))
			.limit(200);
		return rows.map(({ snapshot, ...row }) => {
			const period = reportSnapshotSchema.safeParse(snapshot).data;
			return {
				...row,
				from: period?.from ?? null,
				to: period?.to ?? null,
				createdAt: row.createdAt.toISOString(),
				expiresAt: row.expiresAt?.toISOString() ?? null,
				revokedAt: row.revokedAt?.toISOString() ?? null,
				state: row.revokedAt
					? ("revoked" as const)
					: row.expiresAt && row.expiresAt.getTime() <= Date.now()
						? ("expired" as const)
						: ("live" as const),
			};
		});
	});

/** Figures are worked out again here rather than taken from the preview, so nobody can share made-up ones. */
export const shareReportFn = createServerFn({ method: "POST" })
	.validator(requestSchema.extend({ expiresInDays: z.literal(EXPIRY_DAYS).nullable() }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const { expiresInDays, ...request } = data;
		const snapshot = await buildReport(reportRequest(request));
		const token = newReportToken();
		await db.insert(sharedReports).values({
			brandId: data.brandId,
			token,
			title: data.title,
			snapshot,
			createdBy: session.user.id,
			expiresAt: expiresInDays ? new Date(Date.now() + expiresInDays * 86_400_000) : null,
		});
		await recordActivity(session, { brandId: data.brandId, kind: "report.shared", subject: data.title });
		return { token };
	});

export const revokeReportFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string(), id: z.uuid() }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const [revoked] = await db
			.update(sharedReports)
			.set({ revokedAt: new Date() })
			.where(
				and(eq(sharedReports.id, data.id), eq(sharedReports.brandId, data.brandId), isNull(sharedReports.revokedAt)),
			)
			.returning({ title: sharedReports.title });
		if (!revoked) return;
		await recordActivity(session, { brandId: data.brandId, kind: "report.revoked", subject: revoked.title });
	});

async function isOwnTeam(brandId: string): Promise<boolean> {
	const session = await getAuthSession();
	if (!session) return false;
	return requireBrandAccess(session.user.id, brandId).then(
		() => true,
		() => false,
	);
}

/** Open to anyone holding the link. Answers with the frozen snapshot and the owner's own look, or null, and never says why. */
export const openSharedReportFn = createServerFn({ method: "GET" })
	.validator(z.object({ token: z.string().max(200) }))
	.handler(async ({ data }): Promise<{ snapshot: ReportSnapshot; look: ReportLook | null } | null> => {
		setResponseHeader("Cache-Control", "private, no-store");
		const report = await openSharedReport(data.token);
		if (!report) return null;
		const counts =
			!getDeployment().features.readOnly &&
			!isLinkPreview(getRequestHeaders().get("user-agent")) &&
			!(await isOwnTeam(report.brandId));
		if (counts) await countReportView(report.id);
		return { snapshot: report.snapshot, look: await lookOfBrand(report.brandId) };
	});
