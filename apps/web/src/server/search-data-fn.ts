import { createServerFn } from "@tanstack/react-start";
import { SEARCH_KINDS, searchDataSchema } from "@workspace/lib/search-data/types";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { SEARCH_PROVIDERS } from "@/lib/search-data";
import { recordActivity } from "@/server/activity";
import { checkSearch, getBacklinksPage, getKeywordsPage, importSearch } from "@/server/search-data";
import { connectConsole, disconnectConsole, getSearchSources, setSearchSource } from "@/server/search-settings";

const brandInput = z.object({ brandId: z.string() });
const input = brandInput.extend({ domain: z.string().max(255).optional() });
const provider = z.enum(SEARCH_PROVIDERS);
const PROVIDER_NAMES = { search_console: "Google Search Console", dataforseo: "DataForSEO" };
const viewInput = brandInput.extend({ site: z.string().max(255).optional(), from: provider.optional() });

export const getKeywordsFn = createServerFn({ method: "GET" })
	.validator(viewInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getKeywordsPage(data.brandId, data);
	});

export const getBacklinksFn = createServerFn({ method: "GET" })
	.validator(viewInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getBacklinksPage(data.brandId, data);
	});

export const checkSearchFn = createServerFn({ method: "POST" })
	.validator(input.extend({ kind: z.enum(SEARCH_KINDS), provider }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const site = await checkSearch(data.brandId, data.kind, data.provider, data.domain);
		await recordActivity(session, { brandId: data.brandId, kind: `${data.kind}.checked`, subject: site.domain });
	});

export const importSearchFn = createServerFn({ method: "POST" })
	.validator(input.extend({ result: searchDataSchema }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const site = await importSearch(data.brandId, data.result, data.domain);
		await recordActivity(session, {
			brandId: data.brandId,
			kind: `${data.result.kind}.imported`,
			subject: site.domain,
		});
	});

export const getSearchSourcesFn = createServerFn({ method: "GET" })
	.validator(brandInput)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return getSearchSources(data.brandId);
	});

export const setSearchSourceFn = createServerFn({ method: "POST" })
	.validator(brandInput.extend({ provider, on: z.boolean() }))
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		await setSearchSource(data.brandId, data.provider, data.on);
		await recordActivity(session, {
			brandId: data.brandId,
			kind: data.on ? "search.source_on" : "search.source_off",
			subject: PROVIDER_NAMES[data.provider],
		});
	});

export const connectConsoleFn = createServerFn({ method: "POST" })
	.validator(
		brandInput.extend({ keyFile: z.string().min(1).max(20_000), method: z.enum(["DNS_TXT", "META"]).optional() }),
	)
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		const result = await connectConsole(data.brandId, data.keyFile, data.method);
		if (result.connected) {
			await recordActivity(session, {
				brandId: data.brandId,
				kind: "search.connected",
				subject: PROVIDER_NAMES.search_console,
			});
		}
		return result;
	});

export const disconnectConsoleFn = createServerFn({ method: "POST" })
	.validator(brandInput)
	.handler(async ({ data }) => {
		const session = await requireBrandSession(data.brandId);
		await disconnectConsole(data.brandId);
		await recordActivity(session, {
			brandId: data.brandId,
			kind: "search.disconnected",
			subject: PROVIDER_NAMES.search_console,
		});
	});
