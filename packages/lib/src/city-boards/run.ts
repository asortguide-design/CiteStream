/**
 * Fills one city board, in the worker. In order:
 *   1. write ten questions a customer in that city might ask (the first time only)
 *   2. ask an AI assistant each one twice, because its answers vary
 *   3. list the businesses each answer named, and join different spellings of one name
 *   4. count how many answers named each
 */
import { type ModelConfig, parseScrapeTargets } from "@workspace/config/scrape-targets";
import { z } from "zod";
import { type Answer, askAll, checkTarget, namedIn } from "../brand-check/ask";
import { tally } from "../brand-check/types";
import { runStructuredCompletionPrompt } from "../onboarding/llm";
import { type BoardResult, boardResultSchema, countBusinesses, type NameGroup } from "./types";

const QUESTIONS = 10;
const ROUNDS = 2;
/** Out of twenty. With fewer, the counts say little. */
const MIN_ANSWERS = 12;
const ANSWERS_PER_READING = 5;
const MOST_SOURCES = 8;

const questionsSchema = z.object({ questions: z.array(z.string()).describe(`Exactly ${QUESTIONS} questions.`) });
const groupsSchema = z.object({
	groups: z.array(z.object({ name: z.string(), spellings: z.array(z.string()) })),
});

const questionsPrompt = (category: string, city: string) =>
	`Write exactly ${QUESTIONS} questions that different customers would type into ChatGPT when choosing among ${category} in ${city}.

- Every question must mention ${city}.
- A good answer must recommend specific businesses by name. Never name one yourself.
- Cover different needs: a plain "best" question, particular services, price, trust and reviews, opening hours, a first visit, families, and urgent needs, wherever they fit.
- Under 15 words each, in English, the way people really type.`;

const groupsPrompt = (names: string[], category: string, city: string) =>
	`These names come from AI answers about ${category} in ${city}. Some are the same business written differently, or branches of one chain.

Put each set of names for one business in a group, and use the clearest of its own spellings as the group's name. Copy names exactly. Leave out names that stand alone. When unsure whether two are the same business, keep them apart.

${names.map((name) => `- ${name}`).join("\n")}`;

async function writeQuestions(category: string, city: string): Promise<string[]> {
	const { object } = await runStructuredCompletionPrompt(questionsPrompt(category, city), questionsSchema);
	return [...new Set(object.questions.map((question) => question.trim()).filter(Boolean))].slice(0, QUESTIONS);
}

async function askInRounds(target: ModelConfig, questions: string[]): Promise<Answer[]> {
	const answers: Answer[] = [];
	for (let round = 0; round < ROUNDS; round++) answers.push(...(await askAll(target, questions)));
	return answers;
}

async function readAll(answers: Answer[]): Promise<string[][]> {
	const parts = Array.from({ length: Math.ceil(answers.length / ANSWERS_PER_READING) }, (_, index) =>
		answers.slice(index * ANSWERS_PER_READING, (index + 1) * ANSWERS_PER_READING),
	);
	return (await Promise.all(parts.map((part) => namedIn(part.map(({ text }) => text))))).flat();
}

async function joinSpellings(names: string[], category: string, city: string): Promise<NameGroup[]> {
	if (names.length < 2) return [];
	const { object } = await runStructuredCompletionPrompt(groupsPrompt(names, category, city), groupsSchema);
	return object.groups;
}

export async function runCityBoard(
	board: { category: string; city: string; questions: string[] },
	target: ModelConfig = checkTarget(parseScrapeTargets(process.env.SCRAPE_TARGETS)),
): Promise<{ questions: string[]; result: BoardResult }> {
	const { category, city } = board;
	const questions = board.questions.length > 0 ? board.questions : await writeQuestions(category, city);
	const answers = await askInRounds(target, questions);
	if (answers.length < MIN_ANSWERS) throw new Error(`Only ${answers.length} questions were answered`);
	const named = await readAll(answers);
	const groups = await joinSpellings([...new Set(named.flat())], category, city);
	return {
		questions,
		result: boardResultSchema.parse({
			version: 1,
			model: target.model,
			answers: answers.length,
			businesses: countBusinesses(named, groups),
			sources: tally(
				answers.map(({ sites }) => sites),
				MOST_SOURCES,
			),
		}),
	};
}
