import { db } from "@workspace/lib/db/db";
import { contentDrafts, wordpressSites } from "@workspace/lib/db/schema";
import { decryptSecret, encryptSecret, getKeyring } from "@workspace/lib/secrets";
import { and, eq } from "drizzle-orm";
import { bodyHtml, pageDescription } from "@/lib/content-export";
import { type WordpressType, wordpressSiteUrl } from "@/lib/wordpress";
import { m } from "@/paraglide/messages";
import { encryptionReady } from "@/server/google-api";
import {
	createWordpressDraft,
	findWordpressApi,
	getWordpressPost,
	updateWordpressPost,
	WordpressError,
	type WordpressLogin,
	type WordpressPost,
	type WordpressProblem,
} from "@/server/wordpress-api";

export interface WordpressConnection {
	siteUrl: string;
	username: string;
	postType: WordpressType;
}

export interface WordpressState {
	/** Never includes the password. */
	site: WordpressConnection | null;
	/** Whether this server has the key it needs to store a password safely. */
	canConnect: boolean;
}

const passwordContext = (brandId: string) => `wordpress:${brandId}`;

const PROBLEM_MESSAGES: Record<WordpressProblem, () => string> = {
	unreachable: m.wp_unreachable,
	moved: m.wp_moved,
	no_api: m.wp_no_api,
	bad_login: m.wp_bad_login,
	not_allowed: m.wp_not_allowed,
	gone: m.wp_gone,
	key_unreadable: m.wp_key_unreadable,
	unknown: m.wp_unknown,
};

async function explained<T>(work: () => Promise<T>): Promise<T> {
	try {
		return await work();
	} catch (error) {
		if (error instanceof WordpressError) throw new Error(PROBLEM_MESSAGES[error.problem]());
		throw error;
	}
}

async function findSite(brandId: string) {
	const [site] = await db.select().from(wordpressSites).where(eq(wordpressSites.brandId, brandId));
	return site;
}

export async function getWordpress(brandId: string): Promise<WordpressState> {
	const site = await findSite(brandId);
	return {
		site: site ? { siteUrl: site.siteUrl, username: site.username, postType: site.postType as WordpressType } : null,
		canConnect: encryptionReady(),
	};
}

export async function connectWordpress(
	brandId: string,
	input: { url: string; username: string; password: string; postType: WordpressType },
): Promise<{ siteUrl: string }> {
	const siteUrl = wordpressSiteUrl(input.url);
	if (!siteUrl) throw new Error(m.wp_bad_address());
	const keyring = getKeyring();
	if (!keyring) throw new Error(m.encryption_key_needed());

	const apiUrl = await explained(() => findWordpressApi(siteUrl, input.username, input.password, input.postType));
	const encryptedPassword = await encryptSecret(input.password, {
		key: keyring.primary,
		aad: passwordContext(brandId),
	});
	const site = { siteUrl, apiUrl, username: input.username, encryptedPassword, postType: input.postType };
	await db.transaction(async (tx) => {
		const [before] = await tx
			.select({ siteUrl: wordpressSites.siteUrl })
			.from(wordpressSites)
			.where(eq(wordpressSites.brandId, brandId));
		// Post ids mean something else on another site.
		if (before?.siteUrl !== siteUrl) await forgetCopies(brandId, tx);
		await tx
			.insert(wordpressSites)
			.values({ brandId, ...site })
			.onConflictDoUpdate({ target: wordpressSites.brandId, set: { ...site, updatedAt: new Date() } });
	});
	return { siteUrl };
}

const forgetCopies = (brandId: string, conn: Pick<typeof db, "update">) =>
	conn.update(contentDrafts).set({ wordpressId: null, wordpressType: null }).where(eq(contentDrafts.brandId, brandId));

export async function disconnectWordpress(brandId: string): Promise<void> {
	await db.transaction(async (tx) => {
		await tx.delete(wordpressSites).where(eq(wordpressSites.brandId, brandId));
		await forgetCopies(brandId, tx);
	});
}

async function signIn(brandId: string): Promise<{ login: WordpressLogin; postType: WordpressType }> {
	const site = await findSite(brandId);
	if (!site) throw new Error(m.wp_not_connected());
	try {
		const keyring = getKeyring();
		if (!keyring) throw new Error("no key");
		const password = await decryptSecret(site.encryptedPassword, { keyring, aad: passwordContext(brandId) });
		return {
			login: { apiUrl: site.apiUrl, username: site.username, password },
			postType: site.postType as WordpressType,
		};
	} catch {
		throw new WordpressError("key_unreadable");
	}
}

const ownDraft = (brandId: string, draftId: string) =>
	and(eq(contentDrafts.id, draftId), eq(contentDrafts.brandId, brandId));

async function requireDraft(brandId: string, draftId: string) {
	const [draft] = await db.select().from(contentDrafts).where(ownDraft(brandId, draftId));
	if (!draft) throw new Error(m.draft_not_found());
	return draft;
}

type Draft = Awaited<ReturnType<typeof requireDraft>>;

/** Null when this draft has no copy there, or someone has deleted it. */
async function copyOf<T>(draft: Draft, use: (type: WordpressType, id: number) => Promise<T>): Promise<T | null> {
	if (!draft.wordpressId || !draft.wordpressType) return null;
	try {
		return await use(draft.wordpressType as WordpressType, draft.wordpressId);
	} catch (error) {
		if (error instanceof WordpressError && error.problem === "gone") return null;
		throw error;
	}
}

export interface SentDraft {
	title: string;
	/** Its public address, once it's live there. */
	liveUrl: string | null;
}

const liveUrlOf = (post: WordpressPost) =>
	post.status === "publish" && /^https?:\/\//.test(post.link) ? post.link : null;

/** Puts the page in WordPress as a draft, or replaces the text of the copy already there. */
export const sendToWordpress = (brandId: string, draftId: string): Promise<SentDraft> =>
	explained(async () => {
		const draft = await requireDraft(brandId, draftId);
		const { login, postType } = await signIn(brandId);
		const page = { title: draft.title, content: await bodyHtml(draft.body) };

		// A copy in the trash still takes edits, so it's looked at before it's updated.
		const updated = await copyOf(draft, async (type, id) => {
			await getWordpressPost(login, type, id);
			return updateWordpressPost(login, type, id, page);
		});
		if (updated) return { title: draft.title, liveUrl: liveUrlOf(updated) };

		const created = await createWordpressDraft(login, postType, { ...page, excerpt: pageDescription(draft.body) });
		await db
			.update(contentDrafts)
			.set({ wordpressId: created.id, wordpressType: postType })
			.where(ownDraft(brandId, draftId));
		return { title: draft.title, liveUrl: null };
	});

export const checkWordpress = (brandId: string, draftId: string): Promise<SentDraft> =>
	explained(async () => {
		const draft = await requireDraft(brandId, draftId);
		const { login } = await signIn(brandId);
		const post = await copyOf(draft, (type, id) => getWordpressPost(login, type, id));
		if (!post) {
			await db.update(contentDrafts).set({ wordpressId: null, wordpressType: null }).where(ownDraft(brandId, draftId));
			throw new WordpressError("gone");
		}
		return { title: draft.title, liveUrl: liveUrlOf(post) };
	});
