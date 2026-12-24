import { extractDomain } from "@workspace/lib/citations/domain-categories";
import { db } from "@workspace/lib/db/db";
import { brands, searchSettings } from "@workspace/lib/db/schema";
import { canCheckSearch } from "@workspace/lib/search-data";
import { eq } from "drizzle-orm";
import { SEARCH_PROVIDERS, type SearchProvider } from "@/lib/search-data";
import type { TrafficProblem } from "@/lib/traffic";
import { m } from "@/paraglide/messages";
import {
	encryptionReady,
	GoogleApiError,
	openServiceAccount,
	readServiceAccount,
	type ServiceAccount,
	sealServiceAccount,
} from "@/server/google-api";
import { claimSite, findProperty, type ProofMethod, type SiteProofs, siteProofs } from "@/server/search-console";

export interface SearchSources {
	on: Record<SearchProvider, boolean>;
	console: { propertyUrl: string; accountEmail: string } | null;
	/** Whether this server has the key it needs to store a connection safely. */
	canConnect: boolean;
	/** Whether DataForSEO's login is set on the server. */
	hasDataForSeoLogin: boolean;
}

const credentialContext = (brandId: string) => `search-console:${brandId}`;

const DEFAULTS = {
	searchConsoleOn: true,
	dataforseoOn: false,
	propertyUrl: null,
	accountEmail: null,
	encryptedCredentials: null,
};

export async function getSearchSettings(brandId: string) {
	const [row] = await db.select().from(searchSettings).where(eq(searchSettings.brandId, brandId)).limit(1);
	return row ?? DEFAULTS;
}

type Settings = Awaited<ReturnType<typeof getSearchSettings>>;

const isOn = (settings: Settings): Record<SearchProvider, boolean> => ({
	search_console: settings.searchConsoleOn,
	dataforseo: settings.dataforseoOn,
});

export const providersOn = (settings: Settings): SearchProvider[] =>
	SEARCH_PROVIDERS.filter((provider) => isOn(settings)[provider]);

export async function getSearchSources(brandId: string): Promise<SearchSources> {
	const settings = await getSearchSettings(brandId);
	const { propertyUrl, accountEmail } = settings;
	return {
		on: isOn(settings),
		console: propertyUrl && accountEmail ? { propertyUrl, accountEmail } : null,
		canConnect: encryptionReady(),
		hasDataForSeoLogin: canCheckSearch(),
	};
}

async function save(brandId: string, change: Partial<typeof searchSettings.$inferInsert>) {
	await db
		.insert(searchSettings)
		.values({ brandId, ...change })
		.onConflictDoUpdate({ target: searchSettings.brandId, set: { ...change, updatedAt: new Date() } });
}

export const setSearchSource = (brandId: string, provider: SearchProvider, on: boolean) =>
	save(brandId, provider === "search_console" ? { searchConsoleOn: on } : { dataforseoOn: on });

export function consoleProblemMessage(problem: TrafficProblem, email: string, site: string): string {
	switch (problem) {
		case "no_access":
		case "bad_property":
			return m.console_no_access({ email, site });
		case "api_disabled":
			return m.console_api_disabled();
		case "key_revoked":
			return m.ga_key_revoked();
		case "key_unreadable":
			return m.ga_key_unreadable();
		case "quota":
		case "unreachable":
			return m.console_unreachable();
		default:
			return m.console_unknown_problem();
	}
}

export type ConnectResult =
	| { connected: true }
	/** The account has no access yet: one of these has to be published first. */
	| { connected: false; proofs: SiteProofs };

/** The address Search Console files the site under, always with a closing slash. */
const homepageOf = (website: string) => `${new URL(website.includes("://") ? website : `https://${website}`).origin}/`;

function proofProblemMessage(problem: TrafficProblem, email: string, site: string): string {
	if (problem === "api_disabled") return m.verification_api_disabled();
	if (problem === "bad_property") return m.proof_not_found();
	return consoleProblemMessage(problem, email, site);
}

/**
 * Google's own page for adding a user turns new service accounts away with "email not found". So an account
 * without access isn't sent there: it proves the site is the owner's by itself. The first call answers with
 * what to publish, and a second one, with the `method` that was used, has Google check it.
 */
export async function connectConsole(brandId: string, keyFile: string, method?: ProofMethod): Promise<ConnectResult> {
	const account = readServiceAccount(keyFile);
	if (!account) throw new Error(m.not_a_service_account_key());
	const sealed = await sealServiceAccount(credentialContext(brandId), account);
	if (!sealed) throw new Error(m.encryption_key_needed());
	const [brand] = await db.select({ website: brands.website }).from(brands).where(eq(brands.id, brandId));
	if (!brand) throw new Error(m.brand_not_found());

	const domain = extractDomain(brand.website);
	const site = { domain, homepage: homepageOf(brand.website) };
	const attempt = async <T>(work: () => Promise<T>, message: typeof consoleProblemMessage): Promise<T> => {
		try {
			return await work();
		} catch (error) {
			if (!(error instanceof GoogleApiError)) throw error;
			console.error("[search-settings] connecting Search Console failed", { brandId, message: error.message });
			throw new Error(message(error.problem, account.email, domain));
		}
	};
	const readableProperty = async () => {
		try {
			return await findProperty(account, domain);
		} catch (error) {
			if (error instanceof GoogleApiError && error.problem === "no_access") return null;
			throw error;
		}
	};

	let propertyUrl = await attempt(readableProperty, consoleProblemMessage);
	if (!propertyUrl && !method) {
		return { connected: false, proofs: await attempt(() => siteProofs(account, site), proofProblemMessage) };
	}
	if (!propertyUrl && method) {
		await attempt(() => claimSite(account, method, site), proofProblemMessage);
		propertyUrl = await attempt(readableProperty, consoleProblemMessage);
		if (!propertyUrl) throw new Error(m.site_verified_not_listed());
	}
	await save(brandId, {
		searchConsoleOn: true,
		propertyUrl,
		accountEmail: account.email,
		encryptedCredentials: sealed,
	});
	return { connected: true };
}

export const disconnectConsole = (brandId: string) =>
	save(brandId, { propertyUrl: null, accountEmail: null, encryptedCredentials: null });

export async function openConsole(brandId: string): Promise<ServiceAccount> {
	const { encryptedCredentials } = await getSearchSettings(brandId);
	if (!encryptedCredentials) throw new Error(m.console_not_connected());
	return openServiceAccount(credentialContext(brandId), encryptedCredentials);
}
