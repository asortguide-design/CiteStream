/** What an agency may put on its reports. Safe to use in the browser. */
export interface ReportLook {
	name: string;
	logo: string | null;
	contact: string | null;
	hideCredit: boolean;
}

export const MAX_LOGO_CHARS = 200_000;

/** Pictures only, and no SVG, which can carry scripts. The browser redraws whatever was picked as a PNG. */
export const isLogo = (value: string): boolean =>
	value.length <= MAX_LOGO_CHARS && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(value);

/** Turns what was typed into a link that opens a mail, a WhatsApp chat or a page. Null when it is none of these. */
export function contactHref(value: string): string | null {
	const text = value.trim();
	if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(text)) return `mailto:${text}`;
	// WhatsApp needs the country code, and a number typed without its + usually lacks it.
	if (/^\+[\d\s()-]+$/.test(text)) {
		const digits = text.replace(/\D/g, "");
		return digits.length >= 10 && digits.length <= 15 ? `https://wa.me/${digits}` : null;
	}
	try {
		const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
		return /^https?:$/.test(url.protocol) && /\.[a-z]{2,}$/i.test(url.hostname) && !url.username ? url.href : null;
	} catch {
		return null;
	}
}
