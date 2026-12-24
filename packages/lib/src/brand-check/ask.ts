/** Asking an AI assistant customers' questions and listing which businesses it named. */
import type { ModelConfig } from "@workspace/config/scrape-targets";
import { z } from "zod";
import { wholeWordPattern } from "../mentions";
import { runStructuredCompletionPrompt } from "../onboarding/llm";
import { getProvider } from "../providers";
import { extractorFor, extractRun } from "../text-extraction";

const ANSWER_CHARS = 6000;

const namedSchema = z.object({
	answers: z.array(z.object({ index: z.number(), companies: z.array(z.string()) })),
});

function namedPrompt(answers: string[]): string {
	return `For each answer below, list every company, clinic, shop, product or service it offers the reader as an option, in the order it names them, spelled as written. Leave out sites that are only cited as a source, and general categories.

${answers.map((text, index) => `<answer index="${index}">\n${text.slice(0, ANSWER_CHARS)}\n</answer>`).join("\n\n")}`;
}

/** ChatGPT if it is set up, as the assistant people know best, and one that searches the web if possible. */
export function checkTarget(targets: ModelConfig[]): ModelConfig {
	const chatgpt = targets.filter((target) => target.model === "chatgpt");
	const pool = chatgpt.length > 0 ? chatgpt : targets;
	const target = pool.find((candidate) => candidate.webSearch) ?? pool[0];
	if (!target) throw new Error("SCRAPE_TARGETS is empty, so there is no AI to ask");
	return target;
}

export interface Answer {
	question: string;
	text: string;
	sites: string[];
}

async function ask(target: ModelConfig, question: string): Promise<Answer> {
	const { rawOutput } = await getProvider(target.provider).run(target.model, question, {
		webSearch: target.webSearch,
		version: target.version,
	});
	const { textContent, citations } = extractRun(rawOutput, extractorFor(target));
	if (!textContent) throw new Error("The AI's answer was empty");
	return { question, text: textContent, sites: [...new Set(citations.map((citation) => citation.domain))] };
}

/** Asks every question at once. One that fails is left out, so the caller decides how many are enough. */
export async function askAll(target: ModelConfig, questions: string[]): Promise<Answer[]> {
	const asked = await Promise.allSettled(questions.map((question) => ask(target, question)));
	for (const failure of asked.filter((result) => result.status === "rejected")) {
		console.warn("[ask] a question failed:", failure.reason);
	}
	return asked.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}

export const names = (text: string, name: string) => name !== "" && wholeWordPattern(name).test(text);

/** The businesses each answer offers. The list comes from a model, so a name counts only if the answer really contains it. */
export async function namedIn(answers: string[]): Promise<string[][]> {
	const { object } = await runStructuredCompletionPrompt(namedPrompt(answers), namedSchema);
	return answers.map((text, index) =>
		(object.answers.find((entry) => entry.index === index)?.companies ?? [])
			.map((name) => name.trim())
			.filter((name) => names(text, name)),
	);
}
