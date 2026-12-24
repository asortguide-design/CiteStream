import { describe, expect, it } from "vitest";
import { AI_ASSISTANTS, AI_SOURCE_PATTERN, assistantFromSource, landingPath } from "@/lib/ai-referrers";

describe("assistantFromSource", () => {
	it.each([
		["chatgpt.com", "chatgpt"],
		["chat.openai.com", "chatgpt"],
		["https://chatgpt.com/c/123?x=1", "chatgpt"],
		["chatgpt.com / referral", "chatgpt"],
		["www.perplexity.ai", "perplexity"],
		["Perplexity", "perplexity"],
		["gemini.google.com", "gemini"],
		["copilot.microsoft.com", "copilot"],
		["edgeservices.bing.com", "copilot"],
		["claude.ai", "claude"],
		["grok.com", "grok"],
		["chat.deepseek.com", "deepseek"],
		["www.meta.ai", "meta-ai"],
		["Meta AI", "meta-ai"],
	])("reads %s as %s", (source, expected) => {
		expect(assistantFromSource(source)).toBe(expected);
	});

	it.each([
		"notchatgpt.com",
		"chatgpt.com.phish.example",
		"chatgpt-tips.com",
		"myclaude.ai",
		"claude.ai.example.org",
		"example.com/?ref=chatgpt.com",
		"example.com/chatgpt.com",
		"google.com",
		"google",
		"openai.com",
		"microsoft.com",
		"bing.com",
		"google.com.gemini",
		"(direct)",
		"(not set)",
		"",
	])("does not take %s for an assistant", (source) => {
		expect(assistantFromSource(source)).toBeNull();
	});

	it("asks Google Analytics for every host it can recognise", () => {
		const pattern = new RegExp(AI_SOURCE_PATTERN);
		for (const host of AI_ASSISTANTS.flatMap((assistant) => [...assistant.hosts, ...assistant.names])) {
			expect(host).toMatch(pattern);
		}
	});
});

describe("landingPath", () => {
	it.each([
		["https://shop.example/Earbuds/?email=a@b.c#top", "/Earbuds"],
		["//shop.example/a", "/a"],
		["/a/b/", "/a/b"],
		["/", "/"],
		["https://shop.example", "/"],
		["https://shop.example?x=1", "/"],
		["pricing", "/pricing"],
		["(not set)", ""],
		["", ""],
	])("turns %j into %j", (raw, path) => {
		expect(landingPath(raw)).toBe(path);
	});
});
