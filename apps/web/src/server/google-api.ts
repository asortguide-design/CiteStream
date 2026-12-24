/**
 * Signing in to Google's APIs as a service account, over plain HTTP. The key file names a token
 * endpoint of its own, which is ignored because whoever supplies the file could point it anywhere.
 */
import { createPrivateKey, type KeyObject, sign } from "node:crypto";
import { decryptSecret, encryptSecret, getKeyring } from "@workspace/lib/secrets";
import { z } from "zod";
import type { TrafficProblem } from "@/lib/traffic";

export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const TIMEOUT_MS = 25_000;

export class GoogleApiError extends Error {
	constructor(readonly problem: TrafficProblem) {
		super(`Google API: ${problem}`);
		this.name = "GoogleApiError";
	}
}

export interface ServiceAccount {
	email: string;
	privateKey: string;
	keyId?: string;
}

const keyFileSchema = z.object({
	type: z.literal("service_account"),
	client_email: z
		.string()
		.max(320)
		.regex(/^[^\s@]+@[^\s@]+\.gserviceaccount\.com$/),
	private_key: z.string().min(1).max(10_000),
	private_key_id: z.string().max(200).optional(),
});

function rsaKey(pem: string): KeyObject | null {
	try {
		const key = createPrivateKey(pem);
		return key.asymmetricKeyType === "rsa" ? key : null;
	} catch {
		return null;
	}
}

/** Keeps only the three fields signing needs. Null for anything but a service account's key file. */
export function readServiceAccount(json: string): ServiceAccount | null {
	let raw: unknown;
	try {
		raw = JSON.parse(json);
	} catch {
		return null;
	}
	const parsed = keyFileSchema.safeParse(raw);
	if (!parsed.success || !rsaKey(parsed.data.private_key)) return null;
	return {
		email: parsed.data.client_email,
		privateKey: parsed.data.private_key,
		...(parsed.data.private_key_id ? { keyId: parsed.data.private_key_id } : {}),
	};
}

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

function signedAssertion(account: ServiceAccount, scope: string, nowSeconds: number): string {
	const key = rsaKey(account.privateKey);
	if (!key) throw new GoogleApiError("key_revoked");
	const header = encode({ alg: "RS256", typ: "JWT", ...(account.keyId ? { kid: account.keyId } : {}) });
	const claims = encode({
		iss: account.email,
		scope,
		aud: GOOGLE_TOKEN_URL,
		iat: nowSeconds,
		exp: nowSeconds + 3600,
	});
	const body = `${header}.${claims}`;
	return `${body}.${sign("RSA-SHA256", Buffer.from(body), key).toString("base64url")}`;
}

async function send(url: string, init: RequestInit): Promise<Response> {
	try {
		return await fetch(url, {
			...init,
			redirect: "error",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
	} catch {
		throw new GoogleApiError("unreachable");
	}
}

async function jsonOf(response: Response): Promise<unknown> {
	try {
		return await response.json();
	} catch {
		return null;
	}
}

const tokenSchema = z.object({ access_token: z.string().min(1) });

export async function accessToken(account: ServiceAccount, scope: string, tokenUrl: string): Promise<string> {
	const response = await send(tokenUrl, {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
			assertion: signedAssertion(account, scope, Math.floor(Date.now() / 1000)),
		}).toString(),
	});
	if (response.status >= 500 || response.status === 429) throw new GoogleApiError("unreachable");
	const parsed = tokenSchema.safeParse(await jsonOf(response));
	if (!response.ok || !parsed.success) throw new GoogleApiError("key_revoked");
	return parsed.data.access_token;
}

const apiErrorSchema = z.object({
	error: z.object({
		status: z.string().optional(),
		message: z.string().optional(),
		details: z.array(z.object({ reason: z.string().optional() })).optional(),
	}),
});

function problemFrom(httpStatus: number, body: unknown): TrafficProblem {
	const parsed = apiErrorSchema.safeParse(body);
	const error = parsed.success ? parsed.data.error : undefined;
	if (httpStatus === 401) return "key_revoked";
	if (httpStatus === 429) return "quota";
	if (httpStatus >= 500) return "unreachable";
	if (httpStatus === 403) {
		const disabled =
			error?.details?.some((detail) => detail.reason === "SERVICE_DISABLED") ||
			/has not been used in project|is disabled/i.test(error?.message ?? "");
		return disabled ? "api_disabled" : "no_access";
	}
	return httpStatus === 400 || httpStatus === 404 ? "bad_property" : "unknown";
}

/** The body Google answered with; a body to send makes it a POST unless `method` says otherwise. */
export async function googleRequest(
	url: string,
	token: string,
	body?: unknown,
	method: "GET" | "POST" | "PUT" = body ? "POST" : "GET",
): Promise<unknown> {
	const response = await send(url, {
		method,
		headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
		...(body ? { body: JSON.stringify(body) } : {}),
	});
	const answer = await jsonOf(response);
	if (!response.ok) throw new GoogleApiError(problemFrom(response.status, answer));
	return answer;
}

/** Null when this server has no encryption key. `context` ties the result to the one place it may be opened. */
export async function sealServiceAccount(context: string, account: ServiceAccount): Promise<string | null> {
	const keyring = getKeyring();
	if (!keyring) return null;
	return encryptSecret(JSON.stringify(account), { key: keyring.primary, aad: context });
}

export async function openServiceAccount(context: string, sealed: string): Promise<ServiceAccount> {
	try {
		const keyring = getKeyring();
		if (!keyring) throw new Error("no key");
		return JSON.parse(await decryptSecret(sealed, { keyring, aad: context })) as ServiceAccount;
	} catch {
		throw new GoogleApiError("key_unreadable");
	}
}

export function encryptionReady(): boolean {
	try {
		return getKeyring() !== null;
	} catch {
		return false;
	}
}
