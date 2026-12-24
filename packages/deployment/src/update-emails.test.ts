import type { BrandWeek } from "@workspace/lib/updates/figures";
import { describe, expect, it } from "vitest";
import { rivalAlertEmail, weeklyEmail } from "./update-emails";

const links = {
	appName: "CiteStream",
	site: "https://app.example.com",
	preferences: "https://app.example.com/emails/t",
};
const week = (change: Partial<BrandWeek> = {}): BrandWeek => ({
	brand: "Glow",
	path: "/app/org/o/brand/glow",
	answers: 120,
	rate: 0.37,
	before: { rate: 0.25, direction: "up" },
	rival: { name: "DermaBay", rate: 0.52 },
	tasks: { open: 3, next: "Write a page" },
	...change,
});

describe("weeklyEmail", () => {
	it("says who is ahead, and links to the brand and to the choices", () => {
		const { subject, text, html } = weeklyEmail([week()], links);
		expect(subject).toBe("AI names DermaBay more often than Glow");
		expect(text).toContain("Named in 37% of 120 AI answers, up from 25% the week before.");
		expect(text).toContain("DermaBay is ahead of you, at 52%.");
		expect(text).toContain("Next to do: Write a page (and 2 more)");
		for (const body of [text, html]) {
			expect(body).toContain("https://app.example.com/app/org/o/brand/glow");
			expect(body).toContain("https://app.example.com/emails/t");
		}
	});

	it("calls nobody ahead when both round to the same number, and compares nothing without a week before", () => {
		const { subject, text } = weeklyEmail(
			[week({ rate: 0.371, rival: { name: "X", rate: 0.374 }, before: null })],
			links,
		);
		expect(subject).toBe("AI named Glow in 37% of answers this week");
		expect(text).toContain("X is level with you");
		expect(text).toContain("Named in 37% of 120 AI answers.");
	});

	it("puts every brand in one email and counts those behind", () => {
		const { subject, text } = weeklyEmail([week(), week({ brand: "Shine", rival: null })], links);
		expect(subject).toBe("Your week in AI answers: a rival is ahead of 1 of your 2 brands");
		expect(text).toContain("Shine");
	});

	it("escapes names in the markup", () => {
		expect(weeklyEmail([week({ brand: "<script>x" })], links).html).not.toContain("<script>");
	});
});

describe("rivalAlertEmail", () => {
	const alert = { brand: "Glow", path: "/app/org/o/brand/glow", title: "X passed you on “best?”", detail: "Now 40%." };

	it("leads with the rival when there is one, and with the count when there are more", () => {
		const one = rivalAlertEmail([alert], links);
		expect(one.subject).toBe("Glow: X passed you on “best?”");
		expect(one.text).toContain("https://app.example.com/app/org/o/brand/glow/actions");
		expect(rivalAlertEmail([alert, alert], links).subject).toBe("Rivals passed you on 2 questions");
	});
});
