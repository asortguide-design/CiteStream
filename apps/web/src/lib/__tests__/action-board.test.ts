import { describe, expect, it } from "vitest";
import { type ActionTiming, changeStatus, compareActions, isOverdue } from "@/lib/action-board";

const now = new Date("2026-03-20T10:00:00Z");
const started = new Date("2026-03-01T10:00:00Z");
const finished = new Date("2026-03-10T10:00:00Z");
const todo: ActionTiming = { status: "todo", startedAt: null, completedAt: null };
const doing: ActionTiming = { status: "doing", startedAt: started, completedAt: null };
const done: ActionTiming = { status: "done", startedAt: started, completedAt: finished };

describe("changeStatus", () => {
	it("measures a baseline when work starts", () => {
		expect(changeStatus(todo, "doing", now)).toEqual({
			status: "doing",
			startedAt: now,
			completedAt: null,
			baseline: "measure",
		});
	});

	it("measures one for work that goes straight to done", () => {
		expect(changeStatus(todo, "done", now)).toMatchObject({ startedAt: now, completedAt: now, baseline: "measure" });
	});

	it("keeps the starting point when work finishes or is reopened", () => {
		expect(changeStatus(doing, "done", now)).toMatchObject({
			startedAt: started,
			completedAt: now,
			baseline: "keep",
		});
		expect(changeStatus(done, "doing", now)).toMatchObject({
			startedAt: started,
			completedAt: null,
			baseline: "keep",
		});
	});

	it("forgets the starting point when work goes back to To Do", () => {
		expect(changeStatus(done, "todo", now)).toEqual({ ...todo, baseline: "clear" });
	});

	it("leaves the completion time alone when nothing changes", () => {
		expect(changeStatus(done, "done", now)).toMatchObject({ completedAt: finished, baseline: "keep" });
	});
});

describe("board order", () => {
	const action = (over: Partial<Parameters<typeof compareActions>[0]>) => ({
		status: "todo" as const,
		priority: "medium" as const,
		dueOn: null,
		completedAt: null,
		createdAt: started,
		...over,
	});

	it("puts priority first, then the nearest due date, with undated work last", () => {
		const undated = action({});
		const soon = action({ dueOn: "2026-03-21" });
		const later = action({ dueOn: "2026-04-21" });
		const high = action({ priority: "high" });
		expect([undated, later, soon, high].sort(compareActions)).toEqual([high, soon, later, undated]);
	});

	it("shows finished work newest first whatever its priority", () => {
		const older = action({ status: "done", priority: "high", completedAt: started });
		const newer = action({ status: "done", priority: "low", completedAt: finished });
		expect([older, newer].sort(compareActions)).toEqual([newer, older]);
	});
});

describe("isOverdue", () => {
	it("counts from the day after the due date, and never for finished work", () => {
		expect(isOverdue({ status: "todo", dueOn: "2026-03-20" }, "2026-03-20")).toBe(false);
		expect(isOverdue({ status: "doing", dueOn: "2026-03-19" }, "2026-03-20")).toBe(true);
		expect(isOverdue({ status: "done", dueOn: "2026-03-19" }, "2026-03-20")).toBe(false);
	});
});
