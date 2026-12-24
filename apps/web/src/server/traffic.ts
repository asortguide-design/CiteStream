import { createServerFn } from "@tanstack/react-start";
import { db } from "@workspace/lib/db/db";
import { trafficConnections } from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { AI_ASSISTANTS, type AssistantId, landingPath } from "@/lib/ai-referrers";
import { requireBrandSession } from "@/lib/auth/helpers";
import { calendarDayInTimezone, resolveTimezone, shiftDateStr } from "@/lib/timezone-utils";
import { MAX_TRAFFIC_ROWS, mergeTrafficRows } from "@/lib/traffic-csv";
import { trafficProblemMessage } from "@/lib/traffic-problem";
import { m } from "@/paraglide/messages";
import { recordActivity } from "@/server/activity";
import { readPropertyId, testGa4 } from "@/server/ga4-client";
import { GoogleApiError, readServiceAccount, sealServiceAccount } from "@/server/google-api";
import {
	credentialContext,
	dropSyncedVisits,
	getTrafficOverview,
	importTraffic,
	syncRange,
	syncTraffic,
} from "@/server/traffic-core";
import { getValueSettings } from "@/server/value-core";

const assistantIds = AI_ASSISTANTS.map((assistant) => assistant.id) as [AssistantId, ...AssistantId[]];

export const getTrafficFn = createServerFn({ method: "GET" })
	.validator(
		z.object({
			brandId: z.string(),
			days: z.union([z.literal(30), z.literal(90), z.literal(180)]).default(30),
			timezone: z.string().default("UTC"),
		}),
	)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getTrafficOverview(data.brandId, data.days, resolveTimezone(data.timezone));
	});

export const connectTrafficFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string(), propertyId: z.string().max(100), keyFile: z.string().min(1).max(20_000) }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const { brandId } = data;
		const propertyId = readPropertyId(data.propertyId);
		if (!propertyId) throw new Error(m.property_id_is_a_number());
		const account = readServiceAccount(data.keyFile);
		if (!account) throw new Error(m.not_a_service_account_key());
		const sealed = await sealServiceAccount(credentialContext(brandId), account);
		if (!sealed) throw new Error(m.encryption_key_needed());

		const { currency } = await getValueSettings(brandId);
		try {
			await testGa4(account, propertyId, { ...syncRange(), currency });
		} catch (error) {
			if (error instanceof GoogleApiError) throw new Error(trafficProblemMessage(error.problem, account.email));
			throw error;
		}

		const values = {
			propertyId,
			accountEmail: account.email,
			encryptedCredentials: sealed,
			lastSyncedAt: null,
			lastError: null,
			updatedAt: new Date(),
		};
		await db.transaction(async (tx) => {
			const [current] = await tx
				.select({ propertyId: trafficConnections.propertyId })
				.from(trafficConnections)
				.where(eq(trafficConnections.brandId, brandId))
				.limit(1);
			// Another property's visits would otherwise stay mixed in with this one's.
			if (current && current.propertyId !== propertyId) await dropSyncedVisits(brandId, tx);
			await tx
				.insert(trafficConnections)
				.values({ brandId, ...values })
				.onConflictDoUpdate({ target: trafficConnections.brandId, set: values });
		});
		await recordActivity(session, { brandId, kind: "traffic.connected", subject: `Google Analytics ${propertyId}` });
		return { problem: await syncTraffic(brandId) };
	});

export const syncTrafficFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string() }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return { problem: await syncTraffic(data.brandId) };
	});

export const disconnectTrafficFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string(), deleteVisits: z.boolean() }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const removed = await db.transaction(async (tx) => {
			const rows = await tx
				.delete(trafficConnections)
				.where(eq(trafficConnections.brandId, data.brandId))
				.returning({ propertyId: trafficConnections.propertyId });
			if (data.deleteVisits) await dropSyncedVisits(data.brandId, tx);
			return rows;
		});
		if (removed.length === 0) return;
		await recordActivity(session, {
			brandId: data.brandId,
			kind: "traffic.disconnected",
			subject: `Google Analytics ${removed[0].propertyId}`,
		});
	});

const importedRow = z.object({
	day: z.iso.date(),
	assistant: z.enum(assistantIds),
	landingPage: z.string().max(2000).transform(landingPath),
	sessions: z.number().int().min(0).max(2_000_000_000),
	conversions: z.number().min(0),
	revenue: z.number().min(0),
});

export const importTrafficFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string(), rows: z.array(importedRow).min(1).max(MAX_TRAFFIC_ROWS) }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const tomorrow = shiftDateStr(calendarDayInTimezone("UTC"), { days: 1 });
		if (data.rows.some((row) => row.day > tomorrow)) throw new Error(m.date_in_the_future());
		await importTraffic(data.brandId, mergeTrafficRows(data.rows));
		await recordActivity(session, {
			brandId: data.brandId,
			kind: "traffic.imported",
			subject: m.count_rows_of_visits({ count: data.rows.length }),
		});
		return { imported: data.rows.length };
	});
