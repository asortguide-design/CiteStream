import { addPitch, deletePitch, listPitches, openPitch } from "@workspace/lib/agency/pitches";
import { saveLook } from "@workspace/lib/agency/store";
import { failCheck, finishCheck, openCheck, organizationVisitor, startCheck } from "@workspace/lib/brand-check/store";
import type { CheckResult } from "@workspace/lib/brand-check/types";
import { db } from "@workspace/lib/db/db";
import { brandChecks, organization, user } from "@workspace/lib/db/schema";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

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

const [MINE, OTHER] = ["agency-test-mine", "agency-test-other"];

async function removeOrganizations() {
	await db.delete(organization).where(inArray(organization.id, [MINE, OTHER]));
	await db.delete(user).where(eq(user.id, MINE));
}

async function pitch() {
	const check = await startCheck(input("glow.in"), organizationVisitor(MINE), 1, 5);
	if (!("token" in check)) throw new Error(check.status);
	return addPitch({ organizationId: MINE, checkToken: check.token, note: "Hello", createdBy: MINE });
}

describe("pitches", () => {
	beforeEach(async () => {
		await removeOrganizations();
		await db.insert(user).values({ id: MINE, name: "Owner", email: "owner@agency-test.example" });
		await db
			.insert(organization)
			.values([MINE, OTHER].map((id) => ({ id, name: id, slug: id, createdAt: new Date() })));
	});

	afterAll(removeOrganizations);

	it("open under the agency's look, or its organization's name before it has one", async () => {
		const token = await pitch();
		expect((await openPitch(token))?.look).toMatchObject({ name: MINE, logo: null });
		await saveLook(MINE, { name: "Udaan", logo: null, contact: "hi@udaan.example", hideCredit: true });
		expect(await openPitch(token)).toMatchObject({ note: "Hello", look: { name: "Udaan", hideCredit: true } });
	});

	it("can only be deleted by the organization that made them, and the link dies with them", async () => {
		const token = await pitch();
		const [{ id }] = await listPitches(MINE);
		expect(await listPitches(OTHER)).toEqual([]);
		await deletePitch(OTHER, id);
		expect(await openPitch(token)).not.toBeNull();
		await deletePitch(MINE, id);
		expect(await openPitch(token)).toBeNull();
	});

	it("don't use up strangers' free checks, or the other way round", async () => {
		const organizationCheck = (site: string) => startCheck(input(site), organizationVisitor(MINE), 1, 2);
		expect((await startCheck(input("a.in"), "stranger", 1)).status).toBe("started");
		expect((await organizationCheck("b.in")).status).toBe("started");
		expect((await organizationCheck("c.in")).status).toBe("started");
		expect((await organizationCheck("d.in")).status).toBe("visitor_limit");
		expect((await startCheck(input("e.in"), "someone else", 2)).status).toBe("started");
	});
});
