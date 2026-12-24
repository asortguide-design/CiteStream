import type { CitationCategory } from "@workspace/lib/citations/domain-categories";
import { describe, expect, it } from "vitest";
import { type CitedDomainPage, discoverRivals, nameFromDomain } from "@/lib/rivals";

const page = (domain: string, prompt: string, count: number, path = "/"): CitedDomainPage => ({
	prompt_id: prompt,
	domain,
	url: `https://${domain}${path}`,
	title: null,
	count,
});

describe("discoverRivals", () => {
	const category = (page: CitedDomainPage): CitationCategory => (page.url.includes("/blog") ? "editorial" : "other");

	it("needs repeated citations over more than one question", () => {
		const pages = [page("a.example", "p1", 9), page("b.example", "p1", 2), page("b.example", "p2", 2)];
		expect(discoverRivals(pages, category)).toEqual([]);
	});

	it("leaves out a site cited mostly for its articles", () => {
		const pages = [page("a.example", "p1", 2), page("a.example", "p2", 8, "/blog")];
		expect(discoverRivals(pages, category)).toEqual([]);
	});

	it("adds up a domain with and without www and names its most cited page", () => {
		const pages = [page("www.acme-audio.example", "p1", 3, "/x"), page("acme-audio.example", "p2", 4, "/y")];
		expect(discoverRivals(pages, category)).toMatchObject([
			{ domain: "acme-audio.example", name: "Acme Audio", citations: 7, questions: 2, page: { url: pages[1].url } },
		]);
	});
});

describe("nameFromDomain", () => {
	it("copes with one-letter and hyphenated names", () => {
		expect(nameFromDomain("x.com")).toBe("X");
		expect(nameFromDomain("big--blue.co.uk")).toBe("Big Blue");
	});
});
