import { describe, expect, it } from "vitest";
import {
	ANSWERS_PER_CALL,
	acceptConflicts,
	claimContext,
	estimateCalls,
	type FindingRow,
	groupFindings,
	locateClaim,
	MAX_CALLS_PER_CHECK,
	planCalls,
} from "@/lib/fact-check";

const ANSWER =
	"Here goes:\n\n1. **Acme** has weaker bass, and its  warranty lasts only *six months*.\n2. Other is fine.";

describe("finding a claim in an answer", () => {
	it("looks past markdown, case, spacing and curly quotes, and returns the answer's own words", () => {
		const range = locateClaim(ANSWER, "acme has weaker bass, and its warranty lasts only six months");
		expect(range && ANSWER.slice(range.start, range.end)).toBe(
			"Acme** has weaker bass, and its  warranty lasts only *six months",
		);
		expect(locateClaim("It’s “ready” now, honestly", 'it\'s "ready" now')).not.toBeNull();
	});

	it("refuses a claim the answer doesn't make, or one too short to mean anything", () => {
		expect(locateClaim(ANSWER, "its warranty lasts only three months")).toBeNull();
		expect(locateClaim(ANSWER, "Acme")).toBeNull();
		expect(locateClaim(ANSWER, "   ")).toBeNull();
	});

	it("keeps offsets right after characters that change length in lower case", () => {
		const text = "İstanbul office is open all week";
		const range = locateClaim(text, "open all week");
		expect(range && text.slice(range.start, range.end)).toBe("open all week");
	});

	it("shows the claim with the words around it", () => {
		const context = claimContext(ANSWER, "warranty lasts only six months", 20);
		expect(context.claim).toBe("warranty lasts only six months");
		expect(context.before.startsWith("… ")).toBe(true);
		expect(context.after).toContain("Other");
	});
});

describe("accepting what the model reports", () => {
	const answers = [
		{ runId: "run-1", text: ANSWER },
		{ runId: "run-2", text: "Nothing to see in this answer." },
	];
	const claim = "its warranty lasts only six months";
	const report = (over: object) => ({
		conflicts: [{ answer: "A1", fact: "F1", claim, explanation: "Too short.", ...over }],
	});

	it("maps the ids back and stores the answer's wording", () => {
		expect(acceptConflicts(report({}), answers, ["fact-1"])).toEqual([
			{ runId: "run-1", factId: "fact-1", claim: "its  warranty lasts only *six months", explanation: "Too short." },
		]);
	});

	it.each([
		["an answer it wasn't given", { answer: "A9" }],
		["a fact it wasn't given", { fact: "F2" }],
		["swapped ids", { answer: "F1", fact: "A1" }],
		["a raw id", { answer: "run-1" }],
		["a claim from another answer", { answer: "A2" }],
		["an empty explanation", { explanation: " " }],
	])("drops %s", (_name, over) => {
		expect(acceptConflicts(report(over), answers, ["fact-1"])).toEqual([]);
	});

	it("keeps one finding per answer and fact", () => {
		const twice = { conflicts: [...report({}).conflicts, ...report({ claim: "Acme has weaker bass" }).conflicts] };
		expect(acceptConflicts(twice, answers, ["fact-1"])).toHaveLength(1);
	});
});

describe("spending", () => {
	const answers = (count: number, size = 100) =>
		Array.from({ length: count }, (_, index) => ({ runId: `${index}`, text: "x".repeat(size) }));

	it("never plans more calls than one check may make", () => {
		const calls = planCalls(answers(500));
		expect(calls).toHaveLength(MAX_CALLS_PER_CHECK);
		expect(calls.every((call) => call.length <= ANSWERS_PER_CALL)).toBe(true);
	});

	it("puts fewer long answers in a call", () => {
		expect(planCalls(answers(8, 12_000)).map((call) => call.length)).toEqual([4, 4]);
	});

	it("estimates the calls before they are made", () => {
		expect(estimateCalls(0)).toEqual({ answers: 0, calls: 0 });
		expect(estimateCalls(9)).toEqual({ answers: 9, calls: 2 });
		expect(estimateCalls(1000)).toEqual({ answers: 40, calls: 5 });
	});
});

describe("grouping repeated claims", () => {
	const row = (id: string, over: Partial<FindingRow> = {}): FindingRow => ({
		id,
		factId: "f",
		claim: "its warranty lasts only six months.",
		status: "open",
		answeredAt: `2026-01-0${id}T00:00:00.000Z`,
		model: "chatgpt",
		promptId: "p",
		...over,
	});

	it("joins the same words against the same fact, newest answer first", () => {
		const [group, other] = groupFindings([
			row("1"),
			row("2", { claim: "**Its warranty** lasts only six months", model: "claude", promptId: "q" }),
			row("3", { factId: "g" }),
		]);
		expect(group.findings.map((finding) => finding.id)).toEqual(["2", "1"]);
		expect(group).toMatchObject({ models: ["claude", "chatgpt"], promptIds: ["q", "p"] });
		expect(other.findings).toHaveLength(1);
	});

	it("is open while any answer in it is", () => {
		expect(groupFindings([row("1"), row("2", { status: "dismissed" })])[0].status).toBe("open");
		expect(groupFindings([row("1", { status: "confirmed" })])[0].status).toBe("confirmed");
	});
});
