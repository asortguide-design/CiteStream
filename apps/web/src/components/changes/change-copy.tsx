import { getModelMeta } from "@workspace/config/models";
import type { ReactNode } from "react";
import type { BoardItem } from "@/components/add-to-board";
import { Marked, type Tone } from "@/components/kit";
import { RichMessage } from "@/components/rich-message";
import type { PeriodChange } from "@/lib/period-changes";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

const tags = { brand: (children: ReactNode) => <Marked>{children}</Marked> };
const percent = (share: number) => `${Math.round(share * 100)}%`;
const whole = (value: number) => value.toLocaleString(getLocale());

export function changeSubject(change: PeriodChange): string {
	return change.kind === "assistant" ? getModelMeta(change.subject).label : change.subject;
}

export function formatChangeFigure(change: PeriodChange, value: number): string {
	if (change.kind === "source") return whole(value);
	return change.kind === "sentiment" ? `${Math.round(value * 100)}` : percent(value);
}

function questionMessage({ direction, before, after }: PeriodChange) {
	if (direction === "gain") return before === 0 ? m.change_question_started : m.change_question_gain;
	return after === 0 ? m.change_question_stopped : m.change_question_loss;
}

function rivalText({ direction, before, after, subject }: PeriodChange): string {
	if (direction === "loss")
		return before === 0 ? m.change_rival_started({ subject }) : m.change_rival_loss({ subject });
	return after === 0 ? m.change_rival_stopped({ subject }) : m.change_rival_gain({ subject });
}

function sourceText({ after, owner, subject }: PeriodChange): string {
	const isNew = after > 0;
	if (owner === "brand") return isNew ? m.change_own_source_new({ subject }) : m.change_own_source_gone({ subject });
	if (owner === "competitor") {
		return isNew ? m.change_rival_source_new({ subject }) : m.change_rival_source_gone({ subject });
	}
	return isNew ? m.change_source_new({ subject }) : m.change_source_gone({ subject });
}

/** What happened, in one sentence. */
export function ChangeSentence({ change, brand }: { change: PeriodChange; brand: string }) {
	const inputs = { brand, subject: changeSubject(change) };
	if (change.kind === "rival") return rivalText(change);
	if (change.kind === "source") return sourceText(change);
	if (change.kind === "assistant") {
		const message = change.direction === "gain" ? m.change_assistant_gain : m.change_assistant_loss;
		return <RichMessage message={message} inputs={inputs} tags={tags} />;
	}
	const gain = change.direction === "gain";
	if (change.kind === "sentiment" && change.promptId === null) {
		const message = gain ? m.change_sentiment_all_gain : m.change_sentiment_all_loss;
		return <RichMessage message={message} inputs={{ brand }} tags={tags} />;
	}
	const sentiment = gain ? m.change_sentiment_gain : m.change_sentiment_loss;
	const message = change.kind === "question" ? questionMessage(change) : sentiment;
	return <RichMessage message={message} inputs={inputs} tags={tags} />;
}

export function changeBasis(change: PeriodChange): string {
	const answers = { before: whole(change.answersBefore), after: whole(change.answersAfter) };
	if (change.kind === "source") return m.change_citations(answers);
	return change.kind === "sentiment" ? m.change_judged_answers(answers) : m.change_answers(answers);
}

/** Someone else's site coming or going isn't plainly good or bad, so it's only called new or gone. */
export function changeVerdict(change: PeriodChange): { tone: Tone; label: string } {
	if (change.kind === "source" && change.owner === null) {
		return { tone: "neutral", label: change.after > 0 ? m.new_source() : m.dropped_source() };
	}
	return change.direction === "gain" ? { tone: "positive", label: m.better() } : { tone: "negative", label: m.worse() };
}

type Task = Pick<BoardItem, "title" | "detail" | "category">;

function sourceTask(change: PeriodChange): Task | null {
	const inputs = { domain: change.subject, before: whole(change.before), after: whole(change.after) };
	if (change.owner === "brand") {
		return { category: "technical", title: m.fix_own_source_title(), detail: m.fix_own_source_detail(inputs) };
	}
	if (change.owner === "competitor") {
		return { category: "creation", title: m.fix_rival_source_title(inputs), detail: m.fix_rival_source_detail(inputs) };
	}
	return null;
}

function task(change: PeriodChange): Task | null {
	const figures = {
		before: formatChangeFigure(change, change.before),
		after: formatChangeFigure(change, change.after),
	};
	const subject = changeSubject(change);
	switch (change.kind) {
		case "question":
			return {
				category: "existing-content",
				title: m.fix_question_title({ question: subject }),
				detail: m.fix_question_detail(figures),
			};
		case "rival":
			return {
				category: "creation",
				title: m.fix_rival_title({ rival: subject }),
				detail: m.fix_rival_detail({ rival: subject, ...figures }),
			};
		case "assistant":
			return {
				category: "outreach",
				title: m.fix_assistant_title({ assistant: subject }),
				detail: m.fix_assistant_detail({ assistant: subject, ...figures }),
			};
		case "sentiment":
			return {
				category: "accuracy",
				title: change.promptId ? m.fix_sentiment_question_title({ question: subject }) : m.fix_sentiment_title(),
				detail: m.fix_sentiment_detail(figures),
			};
		case "source":
			return sourceTask(change);
	}
}

/** The follow-up a loss deserves; null for good news and for other people's sites. */
export function changeTask(change: PeriodChange): BoardItem | null {
	const found = change.direction === "loss" ? task(change) : null;
	if (!found) return null;
	return {
		...found,
		source: "change",
		sourceKey: `change:${change.id}`,
		priority: change.owner === "brand" || Math.abs(change.after - change.before) >= 0.25 ? "high" : "medium",
		promptIds: change.promptId ? [change.promptId] : undefined,
	};
}
