import { extractDomain } from "@workspace/lib/citations/domain-categories";
import type { ContentFormat } from "@/lib/content-formats";

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’.-][\p{L}\p{M}\p{N}]+)*/gu;
// Bounded, so a long run of unclosed brackets can't make these slow.
const GAP = /\[ADD:[^\]]{0,500}\]/gi;
export const LINK = /(!?)\[([^\]]{0,500})\]\(\s?<?([^\s)>]{1,2000})>?(?:\s"[^"]{0,300}")?\s?\)/g;

const withoutCode = (markdown: string) => markdown.replace(/^(```|~~~)[\s\S]*?(^\1|$(?![\s\S]))/gm, "");

/** Words a reader sees: link targets, code fences and markup don't count. */
export function countWords(markdown: string): number {
	const text = withoutCode(markdown)
		.replace(LINK, "$2")
		.replace(/https?:\/\/\S+/g, "");
	return text.match(WORD)?.length ?? 0;
}

export interface Gap {
	text: string;
	start: number;
	end: number;
}

/** The places still marked `[ADD: …]`. */
export function findGaps(markdown: string): Gap[] {
	return [...markdown.matchAll(GAP)].map((match) => ({
		text: match[0].slice(5, -1).trim(),
		start: match.index,
		end: match.index + match[0].length,
	}));
}

const isProse = (block: string) => !/^(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\||!\[)/.test(block);

export function firstParagraph(markdown: string): string {
	const blocks = withoutCode(markdown)
		.replace(/^#{1,6}\s.*$/gm, "\n$&\n")
		.split(/\n\s*\n/)
		.map((block) => block.trim());
	return blocks.find((block) => block !== "" && isProse(block)) ?? "";
}

/** Too common to show that an opening is about the question. */
const FILLER = new Set(
	"a an and are as at be best can do does for from good has have how i in is it my of on or should that the their to top vs what when where which who why will with worth you your".split(
		" ",
	),
);

const keywords = (text: string) =>
	new Set((text.toLowerCase().match(WORD) ?? []).filter((word) => word.length > 1 && !FILLER.has(word)));

/** Endings vary ("waterproof", "waterproofing"), so a shared five-letter start counts. */
const sameWord = (a: string, b: string) => a === b || (a.length > 4 && b.length > 4 && a.slice(0, 5) === b.slice(0, 5));

function shareCovered(question: string, paragraph: string): number {
	const wanted = [...keywords(question)];
	const present = [...keywords(paragraph)];
	if (wanted.length === 0) return 0;
	return wanted.filter((word) => present.some((other) => sameWord(word, other))).length / wanted.length;
}

const MIN_OPENING_WORDS = 15;

function answersFirst(markdown: string, questions: string[]): boolean {
	const opening = firstParagraph(markdown).replace(GAP, "");
	if (countWords(opening) < MIN_OPENING_WORDS) return false;
	return questions.some((question) => shareCovered(question, opening) >= 0.5);
}

function hasTable(markdown: string): boolean {
	const lines = withoutCode(markdown).split("\n");
	return lines.some((line, i) => {
		const below = lines[i + 1] ?? "";
		return line.includes("|") && below.includes("|") && below.includes("---") && /^[\s|:-]+$/.test(below);
	});
}

export function linkedUrls(markdown: string): string[] {
	const linked = [...markdown.matchAll(LINK)].filter((match) => match[1] === "").map((match) => match[3]);
	const bare = markdown.replace(LINK, "").match(/https?:\/\/[^\s)>\]]+/g) ?? [];
	return [...linked, ...bare].filter((url) => /^https?:\/\//i.test(url));
}

export type CheckId = "answers-first" | "headings" | "source" | "table" | "gaps";

export interface Check {
	id: CheckId;
	passed: boolean;
}

const WANTS_TABLE: ReadonlySet<ContentFormat> = new Set<ContentFormat>(["comparison", "listicle"]);

export function checkReadiness(draft: {
	body: string;
	format: ContentFormat;
	/** The questions it answers, or its title when none are linked. */
	questions: string[];
	website: string;
}): Check[] {
	const { body, format, questions, website } = draft;
	const own = extractDomain(website);
	const isOwn = (domain: string) => own !== "" && (domain === own || domain.endsWith(`.${own}`));
	const checks: Check[] = [
		{ id: "answers-first", passed: answersFirst(body, questions) },
		{ id: "headings", passed: (withoutCode(body).match(/^##\s+\S/gm)?.length ?? 0) >= 2 },
		{ id: "source", passed: linkedUrls(body).some((url) => !isOwn(extractDomain(url))) },
	];
	if (WANTS_TABLE.has(format)) checks.push({ id: "table", passed: hasTable(body) });
	checks.push({ id: "gaps", passed: body.trim() !== "" && findGaps(body).length === 0 });
	return checks;
}
