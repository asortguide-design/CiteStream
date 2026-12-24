export const OUTREACH_STATUSES = ["shortlisted", "contacted", "replied", "won", "declined"] as const;
export type OutreachStatus = (typeof OUTREACH_STATUSES)[number];

/** `encodeURIComponent` leaves line feeds bare, and mail apps expect CRLF. */
export function mailtoHref(mail: { to: string; subject: string; body: string }): string {
	const encode = (text: string) => encodeURIComponent(text.replace(/\r?\n/g, "\r\n"));
	const to = encodeURIComponent(mail.to.trim()).replace(/%40/g, "@");
	return `mailto:${to}?subject=${encode(mail.subject)}&body=${encode(mail.body)}`;
}
