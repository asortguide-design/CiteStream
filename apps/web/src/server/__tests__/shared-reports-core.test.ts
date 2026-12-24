import { beforeEach, describe, expect, it, vi } from "vitest";

const { rows, select } = vi.hoisted(() => {
	const rows: unknown[] = [];
	const chain = { from: () => chain, where: () => chain, limit: async () => rows };
	return { rows, select: vi.fn(() => chain) };
});
vi.mock("@workspace/lib/db/db", () => ({ db: { select } }));

import { isLinkPreview, isReportToken, newReportToken, openSharedReport } from "@/server/shared-reports-core";

const snapshot = {
	version: 1,
	brand: "Tarang",
	title: "March",
	note: "",
	from: "2026-03-01",
	to: "2026-03-31",
	made: "2026-04-01",
	headline: { runs: 0, mentions: 0, questions: 0, previous: null },
	trend: null,
	rivals: null,
	assistants: null,
	questions: null,
	sources: null,
	actions: null,
	value: null,
};

beforeEach(() => {
	rows.length = 0;
	select.mockClear();
});

describe("report tokens", () => {
	it("carry at least 128 random bits and never repeat", () => {
		const tokens = Array.from({ length: 200 }, newReportToken);
		expect(new Set(tokens).size).toBe(200);
		for (const token of tokens) {
			expect(isReportToken(token)).toBe(true);
			expect(Buffer.from(token, "base64url").length * 8).toBeGreaterThanOrEqual(128);
		}
	});
});

describe("openSharedReport", () => {
	it.each(["", "short", "../../etc/passwd", "%".repeat(32), "a".repeat(33)])(
		"answers nothing for %j without asking the database",
		async (token) => {
			expect(await openSharedReport(token)).toBeNull();
			expect(select).not.toHaveBeenCalled();
		},
	);

	it("answers nothing for a link that isn't there", async () => {
		expect(await openSharedReport(newReportToken())).toBeNull();
	});

	it("answers nothing for a snapshot it can't read, rather than an error", async () => {
		rows.push({ id: "1", brandId: "b", snapshot: { version: 99 } });
		expect(await openSharedReport(newReportToken())).toBeNull();
	});

	it("hands over only what the report is made of", async () => {
		rows.push({ id: "1", brandId: "b", snapshot: { ...snapshot, brandId: "b", createdBy: "a@b.example" } });
		expect((await openSharedReport(newReportToken()))?.snapshot).toEqual(snapshot);
	});
});

it("doesn't count a chat app fetching the link as a reader", () => {
	expect(isLinkPreview("WhatsApp/2.23")).toBe(true);
	expect(isLinkPreview("Slackbot-LinkExpanding 1.0")).toBe(true);
	expect(isLinkPreview(null)).toBe(true);
	expect(isLinkPreview("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/604.1")).toBe(false);
});
