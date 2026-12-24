import { db } from "@workspace/lib/db/db";
import { brandOpportunities, libraryDocuments, libraryPoints } from "@workspace/lib/db/schema";
import { type DocumentFailure, type DocumentStatus, MAX_DOCUMENTS } from "@workspace/lib/library/limits";
import { asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { m } from "@/paraglide/messages";

export interface LibraryDocument {
	id: string;
	title: string;
	url: string | null;
	status: DocumentStatus;
	failure: DocumentFailure | null;
	points: number;
	addedAt: string;
}

export interface DocumentPoint {
	id: string;
	point: string;
	quote: string;
}

export interface OpportunitySource {
	id: string;
	point: string;
	document: string;
}

export async function listDocuments(): Promise<LibraryDocument[]> {
	const rows = await db
		.select({
			id: libraryDocuments.id,
			title: libraryDocuments.title,
			url: libraryDocuments.url,
			status: libraryDocuments.status,
			failure: libraryDocuments.failure,
			points: count(libraryPoints.id),
			createdAt: libraryDocuments.createdAt,
		})
		.from(libraryDocuments)
		.leftJoin(libraryPoints, eq(libraryPoints.documentId, libraryDocuments.id))
		.groupBy(libraryDocuments.id)
		.orderBy(desc(libraryDocuments.createdAt), libraryDocuments.id);
	return rows.map(({ createdAt, status, failure, ...row }) => ({
		...row,
		status: status as DocumentStatus,
		failure: failure as DocumentFailure | null,
		addedAt: createdAt.toISOString(),
	}));
}

export async function documentPoints(documentId: string): Promise<DocumentPoint[]> {
	return db
		.select({ id: libraryPoints.id, point: libraryPoints.point, quote: libraryPoints.quote })
		.from(libraryPoints)
		.where(eq(libraryPoints.documentId, documentId))
		.orderBy(asc(libraryPoints.rank));
}

export async function addDocument(input: { title: string; text: string } | { url: string }): Promise<void> {
	const [{ total }] = await db.select({ total: count() }).from(libraryDocuments);
	if (total >= MAX_DOCUMENTS) throw new Error(m.library_is_full({ max: MAX_DOCUMENTS }));
	if ("url" in input) {
		const [known] = await db
			.select({ id: libraryDocuments.id })
			.from(libraryDocuments)
			.where(eq(libraryDocuments.url, input.url));
		if (known) throw new Error(m.link_already_in_library());
		await db.insert(libraryDocuments).values({ title: input.url, url: input.url });
		return;
	}
	const [known] = await db
		.select({ title: libraryDocuments.title })
		.from(libraryDocuments)
		.where(sql`md5(${libraryDocuments.text}) = md5(${input.text})`);
	if (known) throw new Error(m.document_already_in_library({ title: known.title }));
	await db.insert(libraryDocuments).values(input);
}

/** Back in the queue, for the worker to read from the start. */
export async function rereadDocument(id: string): Promise<void> {
	await db
		.update(libraryDocuments)
		.set({ status: "waiting", failure: null })
		.where(sql`${libraryDocuments.id} = ${id} AND ${libraryDocuments.status} = 'failed'`);
}

export async function removeDocument(id: string): Promise<void> {
	await db.delete(libraryDocuments).where(eq(libraryDocuments.id, id));
}

export async function removePoint(id: string): Promise<void> {
	await db.delete(libraryPoints).where(eq(libraryPoints.id, id));
}

/** By opportunity key, for the brand's latest report. Points deleted since are left out. */
export async function opportunitySources(brandId: string): Promise<Record<string, OpportunitySource[]>> {
	const [latest] = await db
		.select({ used: brandOpportunities.libraryPoints })
		.from(brandOpportunities)
		.where(eq(brandOpportunities.brandId, brandId))
		.orderBy(desc(brandOpportunities.createdAt))
		.limit(1);
	const used = latest?.used ?? {};
	const ids = [...new Set(Object.values(used).flat())];
	if (ids.length === 0) return {};
	const rows = await db
		.select({ id: libraryPoints.id, point: libraryPoints.point, document: libraryDocuments.title })
		.from(libraryPoints)
		.innerJoin(libraryDocuments, eq(libraryDocuments.id, libraryPoints.documentId))
		.where(inArray(libraryPoints.id, ids));
	const byId = new Map(rows.map((row) => [row.id, row]));
	return Object.fromEntries(
		Object.entries(used).map(([key, pointIds]) => [key, pointIds.flatMap((id) => byId.get(id) ?? [])]),
	);
}
