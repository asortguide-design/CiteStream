import { describe, expect, it } from "vitest";
import { contactHref, isLogo } from "./look";

describe("contactHref", () => {
	it("opens a mail, a WhatsApp chat or a page", () => {
		expect(contactHref(" hi@agency.in ")).toBe("mailto:hi@agency.in");
		expect(contactHref("+91 98765 43210")).toBe("https://wa.me/919876543210");
		expect(contactHref("agency.in/contact")).toBe("https://agency.in/contact");
	});

	it("refuses a number without its country code and anything that could run code", () => {
		for (const value of ["9876543210", "+91 98", "javascript:alert(1)", "data:text/html,x", "hello", ""]) {
			expect(contactHref(value), value).toBeNull();
		}
	});
});

describe("isLogo", () => {
	it("takes a small picture, not an SVG, a link or something huge", () => {
		expect(isLogo("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
		expect(isLogo("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
		expect(isLogo("https://agency.in/logo.png")).toBe(false);
		expect(isLogo(`data:image/png;base64,${"A".repeat(200_001)}`)).toBe(false);
	});
});
