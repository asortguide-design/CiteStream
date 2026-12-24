import { failCheck, finishCheck, openCheck, startCheck } from "@workspace/lib/brand-check/store";
import type { CheckResult } from "@workspace/lib/brand-check/types";
import { db } from "@workspace/lib/db/db";
import { brandChecks } from "@workspace/lib/db/schema";
import { beforeEach, describe, expect, it } from "vitest";

const input = (website: string) => ({ website, city: null, rival: null });
const result: CheckResult = {
	version: 1,
	brand: "Glow",
	website: "glow.in",
	category: "skin clinic",
	city: null,
	rival: null,
	rivalChosen: false,
	model: "chatgpt",
	answers: [{ question: "best?", brandNamed: true, rivalNamed: false, named: [], sources: [] }],
};

beforeEach(async () => {
	await db.delete(brandChecks);
});

describe("free AI checks", () => {
	it("runs the same request once a day, and again if it failed", async () => {
		const first = await startCheck(input("glow.in"), "a", 50);
		if (first.status !== "started") throw new Error(first.status);
		expect(await startCheck(input("glow.in"), "b", 50)).toEqual({ status: "existing", token: first.token });
		await failCheck(first.id);
		expect((await startCheck(input("glow.in"), "b", 50)).status).toBe("started");
	});

	it("stops one visitor at five, and everybody at the site's limit, even in a burst", async () => {
		const burst = await Promise.all(Array.from({ length: 8 }, (_, i) => startCheck(input(`shop${i}.in`), "a", 6)));
		expect(burst.filter(({ status }) => status === "started")).toHaveLength(5);
		expect(burst.filter(({ status }) => status === "visitor_limit")).toHaveLength(3);
		expect((await startCheck(input("x.in"), "b", 6)).status).toBe("started");
		expect((await startCheck(input("y.in"), "c", 6)).status).toBe("site_limit");
	});

	it("opens by its link, from waiting to done", async () => {
		const check = await startCheck(input("glow.in"), "a", 50);
		if (check.status !== "started") throw new Error(check.status);
		expect(await openCheck(check.token)).toMatchObject({ status: "pending", website: "glow.in" });
		await finishCheck(check.id, result);
		expect(await openCheck(check.token)).toMatchObject({ status: "done", result });
		expect(await openCheck("nope")).toBeNull();
		expect(await openCheck("AAAAAAAAAAAA")).toBeNull();
	});
});
