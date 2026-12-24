import { getModelMeta } from "@workspace/config/models";
import { type CheckResult, checkScore } from "@workspace/lib/brand-check/types";
import { m } from "@/paraglide/messages";

/** The result in one sentence. The page, the link preview and the picture all use this same one. */
export function checkHeadline(result: CheckResult): string {
	const assistant = getModelMeta(result.model).label;
	const { brand, rival } = result;
	const { outcome } = checkScore(result);
	if (rival === null)
		return outcome === "alone" ? m.check_alone({ assistant, brand }) : m.check_nobody({ assistant, brand });
	switch (outcome) {
		case "ahead":
			return m.check_ahead({ assistant, brand, rival });
		case "behind":
			return m.check_behind({ assistant, brand, rival });
		case "level":
			return m.check_level({ assistant, brand, rival });
		default:
			return m.check_neither({ assistant, brand, rival });
	}
}

/** The worker does the asking; an open page only looks every so often at whether it has finished. */
export const lookAgain = (check: { status: string } | null | undefined): number | false =>
	check?.status === "pending" ? 2500 : false;

/** "skin clinic, Gurgaon" */
export function checkSubject({ category, city }: Pick<CheckResult, "category" | "city">): string {
	return [category, city].filter(Boolean).join(", ");
}

export function shareLinks(url: string, text: string): { place: string; href: string }[] {
	const link = encodeURIComponent(url);
	const words = encodeURIComponent(text);
	return [
		{ place: "WhatsApp", href: `https://wa.me/?text=${words}%20${link}` },
		{ place: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${link}` },
		{ place: "X", href: `https://x.com/intent/post?text=${words}&url=${link}` },
	];
}
