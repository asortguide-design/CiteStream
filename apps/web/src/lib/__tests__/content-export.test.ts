import { describe, expect, it } from "vitest";
import { bodyHtml, pageDescription, pageDocument, pageWithFrontMatter } from "@/lib/content-export";

const BODY = `Our **kettle** boils in [two minutes](https://acme.example) [ADD: test result].

## Why

<script>alert(1)</script>

It holds 1.7 litres.`;

describe("page exports", () => {
	it("describes the page from its opening, as plain text", () => {
		expect(pageDescription(BODY)).toBe("Our kettle boils in two minutes .");
		expect(pageDescription("word ".repeat(60)).length).toBeLessThanOrEqual(156);
	});

	it("writes a whole page with its title and description escaped", async () => {
		const page = await pageDocument('Kettles <"best">', BODY, "en");
		expect(page).toContain("<title>Kettles &lt;&quot;best&quot;&gt;</title>");
		expect(page).toContain('<meta name="description" content="Our kettle boils');
		expect(page).toContain("<h2>Why</h2>");
	});

	it("never carries raw HTML from the draft", async () => {
		expect(await bodyHtml(BODY)).not.toContain("<script>");
	});

	it("writes front matter that a title can't break out of", () => {
		const text = pageWithFrontMatter('A "fair" test: kettles', "Body.", "2026-12-24");
		expect(text).toBe(
			'---\ntitle: "A \\"fair\\" test: kettles"\ndescription: "Body."\nslug: "a-fair-test-kettles"\ndate: 2026-12-24\n---\n\nBody.\n',
		);
	});
});
