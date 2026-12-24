import { describe, expect, it } from "vitest";
import { mailtoHref } from "@/lib/outreach-board";
import { breaksPitchRules } from "@/lib/outreach-prompt";

describe("mailtoHref", () => {
	it("round-trips the subject and body, with the line breaks mail apps expect", () => {
		const href = mailtoHref({ to: "ed@site.example", subject: "Q&A? 100%", body: "Hello,\n\nA + B" });
		const url = new URL(href);
		expect(url.pathname).toBe("ed@site.example");
		expect(url.searchParams.get("subject")).toBe("Q&A? 100%");
		expect(href).toContain("Hello%2C%0D%0A%0D%0AA%20%2B%20B");
	});

	it("can't have extra recipients or headers slipped in through the address", () => {
		expect(mailtoHref({ to: "a@b.example?bcc=c@d.example", subject: "", body: "" })).not.toContain("?bcc");
	});
});

describe("breaksPitchRules", () => {
	const body = (text: string) => breaksPitchRules({ subject: "Tarang", body: text });

	it.each([
		"I'm a long-time reader of the site.",
		"I loved your article on earbuds.",
		"We can offer a commission on each sale.",
		"Happy to send free samples in exchange for a review.",
		"As we discussed, here is the sheet.",
	])("refuses %j", (text) => {
		expect(body(text)).toBe(true);
	});

	it("accepts a plain request", () => {
		expect(body("I work at Tarang. Would you consider the Wave 2 for your list? Please pay attention to fit.")).toBe(
			false,
		);
	});
});
