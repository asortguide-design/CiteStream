import * as Sentry from "@sentry/node";
import { getDeployment } from "@workspace/deployment";
import { canSendEmail, sendEmail } from "@workspace/deployment/email";
import { rivalAlertEmail, type UpdateLinks, weeklyEmail } from "@workspace/deployment/update-emails";
import { rivalAlertsForUser, weekForUser } from "@workspace/lib/updates/figures";
import {
	addMissingPreferences,
	claimSend,
	dueRecipients,
	type Recipient,
	releaseSend,
	type UpdateKind,
} from "@workspace/lib/updates/preferences";

/** Twenty minutes after the signals check, so an alert goes out in the same hour. */
export const UPDATE_EMAILS_QUEUE = { name: "send-update-emails", cron: "40 * * * *" } as const;

/** Resend accepts two requests a second on its free plan. */
const PAUSE_MS = 600;
const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

async function contentFor(kind: UpdateKind, { userId, since }: Recipient, links: UpdateLinks, now: Date) {
	if (kind === "weekly") {
		const weeks = await weekForUser(userId, now);
		return weeks.length > 0 ? weeklyEmail(weeks, links) : null;
	}
	const alerts = await rivalAlertsForUser(userId, since, now);
	return alerts.length > 0 ? rivalAlertEmail(alerts, links) : null;
}

/** False when there was nothing to tell this person. */
async function sendUpdate(kind: UpdateKind, to: Recipient, now: Date): Promise<boolean> {
	const { branding } = getDeployment();
	const site = branding.url.replace(/\/$/, "");
	const links = { appName: branding.name, site, preferences: `${site}/emails/${to.token}` };
	const content = await contentFor(kind, to, links, now);
	if (!content || !(await claimSend(kind, to.userId, now))) return false;
	try {
		// These two make Gmail and others show their own Unsubscribe button.
		await sendEmail(to.email, content, {
			"List-Unsubscribe": `<${site}/api/emails/${to.token}>`,
			"List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
		});
		return true;
	} catch (error) {
		await releaseSend(kind, to.userId, to.since);
		throw error;
	}
}

export async function sendUpdateEmailsJob(): Promise<void> {
	if (!canSendEmail()) return;
	const now = new Date();
	// On the hosted service anyone can sign up with someone else's address, so only confirmed ones are written to.
	const verifiedOnly = getDeployment().mode === "cloud";
	await addMissingPreferences();
	for (const kind of ["weekly", "alert"] as const) {
		let sent = 0;
		for (const recipient of await dueRecipients(kind, now, verifiedOnly)) {
			// One address that fails must not keep the others from getting theirs.
			try {
				if (!(await sendUpdate(kind, recipient, now))) continue;
				sent++;
				await pause();
			} catch (error) {
				console.error(`[emails] a ${kind} email failed:`, error);
				Sentry.captureException(error);
			}
		}
		if (sent > 0) console.log(`[emails] ${sent} ${kind} emails sent`);
	}
}
