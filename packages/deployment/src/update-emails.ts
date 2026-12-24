/** The weekly summary and the rival alert. Names come from customers and AI answers, so all of them are escaped. */
import type { BrandWeek, RivalAlert } from "@workspace/lib/updates/figures";
import { type EmailContent, escapeHtml } from "./email-templates";

export interface UpdateLinks {
	appName: string;
	/** The site's address, without a slash at the end. */
	site: string;
	/** Opens this person's email choices without signing in. */
	preferences: string;
}

const percent = (rate: number) => `${Math.round(rate * 100)}%`;
const FONT = "font-family: -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif;";
const MUTED = "color: #55676f;";

/** The app's yellow marker, which mail apps can draw as a plain background. */
const marked = (text: string) => `<span style="background-color: #f9e154; padding: 0 4px;">${escapeHtml(text)}</span>`;

const button = (url: string, label: string) =>
	`<a href="${escapeHtml(url)}" style="display: inline-block; padding: 9px 16px; background-color: #0b5573; color: #ffffff; text-decoration: none; border-radius: 6px; font-size: 14px;">${escapeHtml(label)}</a>`;

/** Tables and inline styles, because Outlook and Gmail drop most other layout. */
function page(heading: string, sections: string[], why: string, { appName, preferences }: UpdateLinks): string {
	const rows = sections
		.map((section) => `<tr><td style="padding: 20px 0; border-top: 1px solid #d9e2e6;">${section}</td></tr>`)
		.join("");
	return `<div style="${FONT} color: #12262f; font-size: 15px; line-height: 1.5;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 560px; margin: 0 auto;">
<tr><td style="padding: 24px 0 16px;"><p style="margin: 0 0 12px; font-weight: bold;">${escapeHtml(appName)}</p><h1 style="margin: 0; font-size: 22px; line-height: 1.3;">${escapeHtml(heading)}</h1></td></tr>
${rows}
<tr><td style="padding: 16px 0; border-top: 1px solid #d9e2e6; font-size: 13px; ${MUTED}">${escapeHtml(why)} <a href="${escapeHtml(preferences)}" style="${MUTED}">Change or stop these emails</a></td></tr>
</table></div>`;
}

const CHANGE = {
	up: (was: string) => `up from ${was} the week before`,
	down: (was: string) => `down from ${was} the week before`,
	same: () => "about the same as the week before",
};

function rateLine({ rate, answers, before }: BrandWeek): string {
	const change = before ? `, ${CHANGE[before.direction](percent(before.rate))}` : "";
	return `Named in ${percent(rate)} of ${answers} AI answers${change}.`;
}

/** Compared as shown, so two equal percentages are never called ahead or behind. */
function rivalLine({ rate, rival }: BrandWeek): string | null {
	if (!rival) return null;
	const [yours, theirs] = [percent(rate), percent(rival.rate)];
	if (yours === theirs) return `${rival.name} is level with you, also at ${theirs}.`;
	return rival.rate > rate
		? `${rival.name} is ahead of you, at ${theirs}.`
		: `You're ahead of every rival you track. The closest is ${rival.name}, at ${theirs}.`;
}

function taskLine({ tasks: { open, next } }: BrandWeek): string | null {
	if (!next) return null;
	return open > 1 ? `Next to do: ${next} (and ${open - 1} more)` : `Next to do: ${next}`;
}

const isAhead = ({ rate, rival }: BrandWeek) =>
	rival !== null && percent(rival.rate) !== percent(rate) && rival.rate > rate;

function weeklySubject(weeks: BrandWeek[]): string {
	const [first] = weeks;
	if (weeks.length === 1) {
		return isAhead(first) && first.rival
			? `AI names ${first.rival.name} more often than ${first.brand}`
			: `AI named ${first.brand} in ${percent(first.rate)} of answers this week`;
	}
	const behind = weeks.filter(isAhead).length;
	return behind > 0
		? `Your week in AI answers: a rival is ahead of ${behind} of your ${weeks.length} brands`
		: `Your week in AI answers: ${weeks.length} brands`;
}

export function weeklyEmail(weeks: BrandWeek[], links: UpdateLinks): EmailContent {
	const why = `You get this every Monday because you track brands in ${links.appName}.`;
	const heading = "Your week in AI answers";
	const lines = (week: BrandWeek) => [rateLine(week), rivalLine(week), taskLine(week)].filter((line) => line !== null);
	return {
		subject: weeklySubject(weeks),
		html: page(
			heading,
			weeks.map((week) => {
				const body = lines(week)
					.map((line) => `<p style="margin: 6px 0;">${escapeHtml(line)}</p>`)
					.join("");
				return `<h2 style="margin: 0 0 8px; font-size: 17px;">${marked(week.brand)}</h2>${body}<p style="margin: 14px 0 0;">${button(links.site + week.path, "See What Changed")}</p>`;
			}),
			why,
			links,
		),
		text: [
			heading,
			...weeks.map((week) => [week.brand, ...lines(week), links.site + week.path].join("\n")),
			`${why} Change or stop these emails: ${links.preferences}`,
		].join("\n\n"),
	};
}

export function rivalAlertEmail(alerts: RivalAlert[], links: UpdateLinks): EmailContent {
	const [first] = alerts;
	const heading = alerts.length === 1 ? "A rival passed you" : `Rivals passed you on ${alerts.length} questions`;
	const why = `You get this when a rival passes one of your brands in ${links.appName}, at most once a day.`;
	const board = (alert: RivalAlert) => `${links.site}${alert.path}/actions`;
	return {
		subject: alerts.length === 1 ? `${first.brand}: ${first.title}` : heading,
		html: page(
			heading,
			alerts.map(
				(alert) =>
					`<p style="margin: 0 0 6px;">${marked(alert.brand)}</p><h2 style="margin: 0 0 6px; font-size: 17px;">${escapeHtml(alert.title)}</h2><p style="margin: 0 0 14px;">${escapeHtml(alert.detail)}</p>${button(board(alert), "Open the Action Board")}`,
			),
			why,
			links,
		),
		text: [
			heading,
			...alerts.map((alert) => [alert.brand, alert.title, alert.detail, board(alert)].join("\n")),
			`${why} Change or stop these emails: ${links.preferences}`,
		].join("\n\n"),
	};
}
