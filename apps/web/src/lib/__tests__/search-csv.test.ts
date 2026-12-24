import { keywordDataSchema, searchDataSchema } from "@workspace/lib/search-data/types";
import { describe, expect, it } from "vitest";
import { MAX_SEARCH_ROWS, readSearchCsv } from "@/lib/search-csv";

describe("readSearchCsv for keywords", () => {
	it("reads a Search Console Queries file", () => {
		const file = 'Top queries,Clicks,Impressions,CTR,Position\nblue shoes,12,"1,200",1%,3.4\nred shoes,0,40,0%,18.2';
		const { data, errors, fileProblem } = readSearchCsv("keywords", file);
		expect(fileProblem).toBeNull();
		expect(errors).toEqual([]);
		expect(data).toMatchObject({ total: 2, topThree: 1, topTen: 1, visits: null });
		expect(keywordDataSchema.parse(data).keywords[0]).toMatchObject({
			keyword: "blue shoes",
			position: 3.4,
			clicks: 12,
			impressions: 1200,
			volume: null,
		});
	});

	it("reads an Ahrefs export and keeps the best place of a keyword listed twice", () => {
		const file = [
			"Keyword,Volume,KD,CPC,Current position,Current URL,Organic traffic",
			"Shoes,900,12,0.5,8,https://a.example/one,10",
			"shoes,900,12,0.5,4,https://a.example/two,40",
		].join("\n");
		const { data } = readSearchCsv("keywords", file);
		expect(data).toMatchObject({ total: 1, visits: 40, keywords: [{ position: 4, url: "https://a.example/two" }] });
	});

	it("reports rows without a position by their line in the file", () => {
		const { data, errors } = readSearchCsv("keywords", "Query,Position\na,2\nb,none\nc,0");
		expect(data).toMatchObject({ total: 1 });
		expect(errors).toEqual([
			{ line: 3, problem: "bad_position", value: "none" },
			{ line: 4, problem: "bad_position", value: "0" },
		]);
	});

	it("refuses a file without the columns it needs", () => {
		expect(readSearchCsv("keywords", "Page,Clicks\n/a,1").fileProblem).toBe("missing_columns");
		expect(readSearchCsv("keywords", "Query,Position").fileProblem).toBe("empty");
		const long = `Query,Position\n${"a,1\n".repeat(MAX_SEARCH_ROWS + 1)}`;
		expect(readSearchCsv("keywords", long).fileProblem).toBe("too_many_rows");
	});

	it("counts everything but lists only what is stored", () => {
		const rows = Array.from({ length: 1500 }, (_, index) => `word ${index},5`).join("\n");
		const { data } = readSearchCsv("keywords", `Query,Position\n${rows}`);
		expect(data).toMatchObject({ total: 1500, topTen: 1500 });
		expect(keywordDataSchema.parse(data).keywords).toHaveLength(1000);
	});
});

describe("readSearchCsv for backlinks", () => {
	it("groups a Latest Links file by site", () => {
		const file =
			"Linking page,Last crawled\nhttps://www.blog.example/a,2026-12-01\nhttps://blog.example/b,2026-12-05\njavascript:alert(1),2026-12-05";
		const { data, errors } = readSearchCsv("backlinks", file);
		expect(errors).toEqual([{ line: 4, problem: "bad_link", value: "javascript:alert(1)" }]);
		expect(searchDataSchema.safeParse(data).success).toBe(true);
		expect(data).toMatchObject({
			total: 2,
			domains: 1,
			referringDomains: [{ domain: "blog.example", links: 2 }],
			anchors: [],
		});
	});

	it("reads a Top Linking Sites file, which has no links", () => {
		const { data } = readSearchCsv("backlinks", 'Site,Linking pages,Target pages\nblog.example,"1,204",3');
		expect(data).toMatchObject({
			total: null,
			domains: 1,
			links: [],
			referringDomains: [{ domain: "blog.example", links: 1204 }],
		});
	});

	it("reads anchors, strength and nofollow from an Ahrefs export", () => {
		const file = [
			"Referring page title,Referring page URL,Domain rating,Target URL,Anchor,Nofollow,First seen",
			"Post,https://x.example/p,72,https://a.example/,Acme,true,2026-10-02 11:00",
			"Post 2,https://y.example/p,30,https://a.example/,Acme,false,not a date",
		].join("\n");
		const { data } = readSearchCsv("backlinks", file);
		expect(data).toMatchObject({
			anchors: [{ text: "Acme", links: 2, domains: 2 }],
			links: [
				{ dofollow: false, strength: 72, firstSeen: "2026-10-02" },
				{ dofollow: true, firstSeen: null },
			],
		});
	});
});
