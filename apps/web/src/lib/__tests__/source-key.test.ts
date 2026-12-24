import { describe, expect, it } from "vitest";
import { sourceKey } from "@/lib/source-key";

describe("sourceKey", () => {
	it("reads the same page alike however it was linked", () => {
		const key = sourceKey("https://acme.com/guide");
		for (const url of [
			"http://www.acme.com/guide/",
			"https://acme.com/guide?utm_source=chatgpt.com",
			"https://acme.com/guide#pricing",
		]) {
			expect(sourceKey(url)).toBe(key);
		}
	});

	it("keeps pages apart by path and by a query that matters", () => {
		expect(sourceKey("https://acme.com/watch?v=1")).not.toBe(sourceKey("https://acme.com/watch?v=2"));
		expect(sourceKey("https://acme.com/a")).not.toBe(sourceKey("https://acme.com/b"));
	});

	it("leaves something that isn't a URL as it is", () => {
		expect(sourceKey("not a url")).toBe("not a url");
	});
});
