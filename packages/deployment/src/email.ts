/** The Resend client is built lazily, so importing this with dummy env (the mode smoke test) needs no key. */
import { Resend } from "resend";
import type { EmailContent } from "./email-templates";

let client: Resend | null = null;

function getResendClient(): Resend {
	if (!client) client = new Resend(process.env.RESEND_API_KEY);
	return client;
}

/** Update emails need a provider; without one they are skipped rather than failing. */
export function canSendEmail(env: Record<string, string | undefined> = process.env): boolean {
	return Boolean(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL);
}

export async function sendEmail(to: string, content: EmailContent, headers?: Record<string, string>): Promise<void> {
	const from = process.env.RESEND_FROM_EMAIL;
	if (!from) throw new Error("RESEND_FROM_EMAIL is not set");
	const { error } = await getResendClient().emails.send({ from, to, ...content, headers });
	if (error) throw new Error(`Resend send failed: ${error.message}`);
}
