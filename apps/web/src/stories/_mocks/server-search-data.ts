import type { SearchData } from "@workspace/lib/search-data/types";
import type { SearchProvider } from "@/lib/search-data";
import type { BacklinksPage, KeywordsPage } from "@/server/search-data";
import type { SearchSources } from "@/server/search-settings";

export const calls: { name: string; data: { domain?: string; result?: SearchData; provider?: SearchProvider } }[] = [];
let keywords: KeywordsPage;
let backlinks: BacklinksPage;
let checkError: string | undefined;
let sources: SearchSources;

export function setMockSearch(next: {
	keywords?: KeywordsPage;
	backlinks?: BacklinksPage;
	checkError?: string;
	sources?: SearchSources;
}) {
	calls.length = 0;
	if (next.keywords) keywords = next.keywords;
	if (next.backlinks) backlinks = next.backlinks;
	if (next.sources) sources = next.sources;
	checkError = next.checkError;
}

export const getKeywordsFn = async () => keywords;
export const getBacklinksFn = async () => backlinks;
export const checkSearchFn = async ({ data }: { data: { domain?: string; provider: SearchProvider } }) => {
	calls.push({ name: "check", data });
	if (checkError) throw new Error(checkError);
};
export const importSearchFn = async ({ data }: { data: { domain?: string; result: SearchData } }) => {
	calls.push({ name: "import", data });
};
export const getSearchSourcesFn = async () => sources;
export const setSearchSourceFn = async ({ data }: { data: { provider: SearchProvider; on: boolean } }) => {
	sources = { ...sources, on: { ...sources.on, [data.provider]: data.on } };
};
export const connectConsoleFn = async () => {
	sources = { ...sources, console: { propertyUrl: "sc-domain:acme.example", accountEmail: "reader@demo.example" } };
	return { connected: true };
};
export const disconnectConsoleFn = async () => {
	sources = { ...sources, console: null };
};
