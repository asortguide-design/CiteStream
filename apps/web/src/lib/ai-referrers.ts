/** The assistants whose visits can be told apart in analytics. Product names, so never translated. */
export const AI_ASSISTANTS = [
	{ id: "chatgpt", label: "ChatGPT", hosts: ["chatgpt.com", "chat.openai.com"], names: ["chatgpt", "openai"] },
	{ id: "perplexity", label: "Perplexity", hosts: ["perplexity.ai"], names: ["perplexity"] },
	{ id: "gemini", label: "Gemini", hosts: ["gemini.google.com", "bard.google.com"], names: ["gemini"] },
	{
		id: "copilot",
		label: "Copilot",
		hosts: ["copilot.microsoft.com", "copilot.com", "copilot.cloud.microsoft", "edgeservices.bing.com"],
		names: ["copilot"],
	},
	{ id: "claude", label: "Claude", hosts: ["claude.ai"], names: ["claude"] },
	{ id: "grok", label: "Grok", hosts: ["grok.com", "grok.x.ai"], names: ["grok"] },
	{ id: "deepseek", label: "DeepSeek", hosts: ["deepseek.com"], names: ["deepseek"] },
	{ id: "meta-ai", label: "Meta AI", hosts: ["meta.ai"], names: [] },
	{ id: "mistral", label: "Mistral", hosts: ["chat.mistral.ai"], names: ["mistral"] },
] as const satisfies readonly { id: string; label: string; hosts: readonly string[]; names: readonly string[] }[];

export type AssistantId = (typeof AI_ASSISTANTS)[number]["id"];

/** Wide on purpose: it only keeps unrelated traffic out of the download, and `assistantFromSource` decides. */
export const AI_SOURCE_PATTERN =
	"chatgpt|openai|perplexity|gemini|bard\\.google|copilot|edgeservices|claude|grok|deepseek|meta\\.ai|mistral";

export function assistantLabel(id: string): string {
	return AI_ASSISTANTS.find((assistant) => assistant.id === id)?.label ?? id;
}

function hostOf(source: string): string {
	return source
		.trim()
		.toLowerCase()
		.replace(/\s*\/\s*(referral|organic|\(none\)|\(not set\)|ai|chat)$/, "")
		.replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
		.replace(/[/?#:].*$/, "")
		.replace(/\.$/, "");
}

/**
 * The assistant behind a referrer or `utm_source`, or null. A host has to be the
 * assistant's own or a subdomain of it, so `chatgpt.com.example` and `notclaude.ai` don't count.
 */
export function assistantFromSource(source: string): AssistantId | null {
	const host = hostOf(source);
	if (!host) return null;
	const match = AI_ASSISTANTS.find(
		(assistant) =>
			assistant.hosts.some((known) => host === known || host.endsWith(`.${known}`)) ||
			(assistant.names as readonly string[]).includes(host) ||
			assistant.id === host ||
			assistant.label.toLowerCase() === host,
	);
	return match?.id ?? null;
}

/** The path alone. A query string can carry a visitor's details, and splits one page into many. */
export function landingPath(raw: string): string {
	const value = raw.trim();
	if (!value || /^\(.*\)$/.test(value)) return "";
	const withoutOrigin = value.replace(/^(?:[a-z][a-z0-9+.-]*:)?\/\/[^/?#]*/i, "");
	const path = withoutOrigin.replace(/[?#].*$/, "") || "/";
	const rooted = path.startsWith("/") ? path : `/${path}`;
	return (rooted.length > 1 ? rooted.replace(/\/+$/, "") || "/" : rooted).slice(0, 500);
}
