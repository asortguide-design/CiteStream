/** The worker's side of the library: each document is read once, and its lessons kept. */
import { asc, eq, sql } from "drizzle-orm";
import { db } from "../db/db";
import { libraryDocuments, libraryPoints } from "../db/schema";
import { runStructuredCompletionPrompt } from "../onboarding";
import { getPageText } from "../website-excerpt";
import { type DocumentFailure, MAX_DOCUMENT_CHARS } from "./limits";
import { type LibraryPoint, pointsPrompt, pointsSchema, quotedPoints, rankPoints, splitDocument } from "./points";

const MAX_ATTEMPTS = 2;
const PARTS_AT_ONCE = 3;
const MIN_DOCUMENT_CHARS = 200;
/** Longer than any document takes, so only a worker that stopped halfway leaves one this old. */
const STALLED_AFTER = sql`interval '30 minutes'`;

type LibraryDocument = typeof libraryDocuments.$inferSelect;

class UnreadableDocument extends Error {
	constructor(readonly failure: DocumentFailure) {
		super(failure);
	}
}

/** Failed rather than tried again, so a document that stops the worker can't do it twice by itself. */
async function failStalledDocuments(): Promise<void> {
	await db
		.update(libraryDocuments)
		.set({ status: "failed", failure: "stopped" })
		.where(sql`${libraryDocuments.status} = 'reading' AND ${libraryDocuments.startedAt} < now() - ${STALLED_AFTER}`);
}

async function claimDocument(): Promise<LibraryDocument | null> {
	const [claimed] = await db
		.update(libraryDocuments)
		.set({ status: "reading", startedAt: new Date() })
		.where(
			eq(
				libraryDocuments.id,
				sql`(
					SELECT id FROM library_documents
					WHERE status = 'waiting'
					ORDER BY created_at, id
					LIMIT 1
					FOR UPDATE SKIP LOCKED
				)`,
			),
		)
		.returning();
	return claimed ?? null;
}

/** Jina Reader opens with the page's own title. */
const pageTitle = (text: string) => /^Title: (.+)$/m.exec(text.slice(0, 500))?.[1].trim().slice(0, 300);

async function documentText(document: LibraryDocument): Promise<{ text: string; title: string }> {
	if (document.text || !document.url) return { text: document.text, title: document.title };
	const text = (await getPageText(document.url)).replaceAll("\0", "").slice(0, MAX_DOCUMENT_CHARS);
	if (!text) throw new UnreadableDocument("unreachable");
	const untitled = document.title === document.url;
	return { text, title: (untitled && pageTitle(text)) || document.title };
}

async function readPart(text: string): Promise<LibraryPoint[]> {
	let failure: unknown;
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		try {
			const { object } = await runStructuredCompletionPrompt(pointsPrompt(text), pointsSchema);
			return quotedPoints(pointsSchema.parse(object).points, text);
		} catch (error) {
			failure = error;
			console.warn(`[library] reading failed (attempt ${attempt}/${MAX_ATTEMPTS}):`, error);
		}
	}
	throw failure;
}

async function readDocument(document: LibraryDocument): Promise<void> {
	const { text, title } = await documentText(document);
	if (text.length < MIN_DOCUMENT_CHARS) throw new UnreadableDocument("empty");
	const parts = splitDocument(text);
	const read: LibraryPoint[][] = [];
	for (let i = 0; i < parts.length; i += PARTS_AT_ONCE) {
		read.push(...(await Promise.all(parts.slice(i, i + PARTS_AT_ONCE).map(readPart))));
	}
	const points = rankPoints(read);
	await db.transaction(async (tx) => {
		const [kept] = await tx
			.update(libraryDocuments)
			.set({ text, title, status: "ready", failure: null, updatedAt: new Date() })
			.where(eq(libraryDocuments.id, document.id))
			.returning({ id: libraryDocuments.id });
		// Deleted while it was being read.
		if (!kept) return;
		await tx.delete(libraryPoints).where(eq(libraryPoints.documentId, document.id));
		if (points.length > 0) {
			await tx.insert(libraryPoints).values(points.map((point, rank) => ({ documentId: document.id, rank, ...point })));
		}
	});
}

/** Reads documents one at a time until none waits or the time is up. */
export async function readWaitingDocuments(budgetMs: number): Promise<{ read: number; failed: number }> {
	await failStalledDocuments();
	const until = Date.now() + budgetMs;
	let read = 0;
	let failed = 0;
	while (Date.now() < until) {
		const document = await claimDocument();
		if (!document) break;
		try {
			await readDocument(document);
			read++;
		} catch (error) {
			failed++;
			console.error(`[library] document ${document.id} not read:`, error);
			const failure = error instanceof UnreadableDocument ? error.failure : "model";
			await db.update(libraryDocuments).set({ status: "failed", failure }).where(eq(libraryDocuments.id, document.id));
		}
	}
	return { read, failed };
}

/** Every document's best lessons first, so a large library is still heard from evenly. */
export async function allLibraryPoints(): Promise<{ id: string; point: string }[]> {
	return db
		.select({ id: libraryPoints.id, point: libraryPoints.point })
		.from(libraryPoints)
		.innerJoin(libraryDocuments, eq(libraryDocuments.id, libraryPoints.documentId))
		.orderBy(asc(libraryPoints.rank), asc(libraryDocuments.createdAt), asc(libraryPoints.id));
}
