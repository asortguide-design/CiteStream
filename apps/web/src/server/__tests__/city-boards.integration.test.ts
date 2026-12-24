import {
	addBoard,
	claimBoard,
	finishBoard,
	hideBusiness,
	listBoards,
	openBoard,
	publishBoard,
	publishedBoards,
	scheduleBoards,
} from "@workspace/lib/city-boards/store";
import { db } from "@workspace/lib/db/db";
import { cityBoards } from "@workspace/lib/db/schema";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const SLUG = "skin-clinics-in-gurgaon";
const result = {
	version: 1 as const,
	model: "chatgpt",
	answers: 20,
	businesses: [
		{ name: "DermaBay", count: 9 },
		{ name: "Glow", count: 4 },
	],
	sources: [],
};

const cleanUp = () => db.delete(cityBoards);

beforeEach(async () => {
	await cleanUp();
	await addBoard("Gurgaon", "skin clinics");
});
afterAll(cleanUp);

async function run() {
	const board = await claimBoard();
	if (!board) throw new Error("nothing was waiting");
	await finishBoard(board.id, ["best?"], result);
	return board.id;
}

describe("city leaderboards", () => {
	it("stay private until published, and leave out hidden businesses", async () => {
		const id = await run();
		expect(await openBoard(SLUG)).toBeNull();
		expect(await publishedBoards()).toEqual([]);
		expect(await openBoard(SLUG, true)).not.toBeNull();
		await publishBoard(id, true);
		await hideBusiness(id, "Glow", true);
		expect((await openBoard(SLUG))?.result.businesses).toEqual([{ name: "DermaBay", count: 9 }]);
		await hideBusiness(id, "Glow", false);
		expect((await openBoard(SLUG))?.result.businesses).toHaveLength(2);
	});

	it("run once, and again after a month only when published", async () => {
		const id = await run();
		expect(await claimBoard()).toBeNull();
		await db.update(cityBoards).set({ ranAt: new Date(Date.now() - 31 * 86_400_000) });
		await scheduleBoards();
		expect((await listBoards())[0].status).toBe("ready");
		await publishBoard(id, true);
		await scheduleBoards();
		expect((await listBoards())[0].status).toBe("waiting");
	});

	it("are made once for each city and category", async () => {
		expect(await addBoard("Gurgaon", "Skin Clinics")).toBe(false);
	});
});
