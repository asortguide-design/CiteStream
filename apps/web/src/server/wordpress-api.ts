/** WordPress's REST API, signed in with an application password. */
import { fetchExternal } from "@workspace/lib/fetch-external";
import { z } from "zod";
import type { WordpressType } from "@/lib/wordpress";

export type WordpressProblem =
	"unreachable" | "moved" | "no_api" | "bad_login" | "not_allowed" | "gone" | "key_unreadable" | "unknown";

export class WordpressError extends Error {
	constructor(readonly problem: WordpressProblem) {
		super(`WordPress: ${problem}`);
		this.name = "WordpressError";
	}
}

export interface WordpressLogin {
	apiUrl: string;
	username: string;
	password: string;
}

const TIMEOUT_MS = 25_000;
// A post comes back with its content, which can be long.
const MAX_BYTES = 4 * 1024 * 1024;

const errorSchema = z.object({ code: z.string() });

function parse(body: string): unknown {
	try {
		return JSON.parse(body);
	} catch {
		return null;
	}
}

function problemFrom(status: number, answer: unknown): WordpressProblem {
	const code = errorSchema.safeParse(answer).data?.code ?? "";
	if (status >= 300 && status < 400) return "moved";
	if (code === "rest_post_invalid_id") return "gone";
	if (code === "rest_no_route" || (status === 404 && !code)) return "no_api";
	if (status === 401) return "bad_login";
	// A firewall in front of the site refuses without WordPress's own error code.
	if (status === 403) return "not_allowed";
	return status >= 500 || status === 429 ? "unreachable" : "unknown";
}

async function request(login: WordpressLogin, path: string, json?: unknown): Promise<unknown> {
	// An API behind ?rest_route= already has its question mark.
	const url = `${login.apiUrl}${login.apiUrl.includes("?") ? path.replace("?", "&") : path}`;
	const token = Buffer.from(`${login.username}:${login.password}`).toString("base64");
	let response: Awaited<ReturnType<typeof fetchExternal>>;
	try {
		response = await fetchExternal(url, {
			headers: { Authorization: `Basic ${token}`, Accept: "application/json" },
			signal: AbortSignal.timeout(TIMEOUT_MS),
			maxBytes: MAX_BYTES,
			// Following one could hand the password to another site.
			followRedirect: false,
			json,
		});
	} catch {
		throw new WordpressError("unreachable");
	}
	const answer = parse(response.body);
	if (response.status < 200 || response.status >= 300) throw new WordpressError(problemFrom(response.status, answer));
	if (answer === null) throw new WordpressError("no_api");
	return answer;
}

const userSchema = z.object({ id: z.number(), capabilities: z.record(z.string(), z.unknown()).optional() });

/** The address its API answers at, once the login is known to work and to be allowed to write. */
export async function findWordpressApi(
	siteUrl: string,
	username: string,
	password: string,
	type: WordpressType,
): Promise<string> {
	let last = new WordpressError("no_api");
	for (const apiUrl of [`${siteUrl}/wp-json/wp/v2`, `${siteUrl}/?rest_route=/wp/v2`]) {
		try {
			const user = userSchema.safeParse(await request({ apiUrl, username, password }, "/users/me?context=edit"));
			if (!user.success) throw new WordpressError("no_api");
			if (!user.data.capabilities?.[`edit_${type}`]) throw new WordpressError("not_allowed");
			return apiUrl;
		} catch (error) {
			if (!(error instanceof WordpressError) || error.problem !== "no_api") throw error;
			last = error;
		}
	}
	throw last;
}

const postSchema = z.object({ id: z.number().int().positive(), status: z.string(), link: z.string() });
export type WordpressPost = z.infer<typeof postSchema>;

function readPost(answer: unknown): WordpressPost {
	const parsed = postSchema.safeParse(answer);
	if (!parsed.success) throw new WordpressError("unknown");
	if (parsed.data.status === "trash") throw new WordpressError("gone");
	return parsed.data;
}

export const getWordpressPost = async (login: WordpressLogin, type: WordpressType, id: number) =>
	readPost(await request(login, `/${type}/${id}?context=edit`));

export const createWordpressDraft = async (
	login: WordpressLogin,
	type: WordpressType,
	page: { title: string; content: string; excerpt: string },
) => readPost(await request(login, `/${type}`, { ...page, status: "draft" }));

/** Leaves its status alone: a live page stays live, with the new text. */
export const updateWordpressPost = async (
	login: WordpressLogin,
	type: WordpressType,
	id: number,
	page: { title: string; content: string },
) => readPost(await request(login, `/${type}/${id}`, page));
