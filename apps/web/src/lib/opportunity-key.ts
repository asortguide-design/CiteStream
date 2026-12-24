/** The report is rewritten weekly with no ids, so an opportunity is known by its category and wording. */
export function opportunityKey({ category, title }: { category: string; title: string }): string {
	const words = title.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
	return `opportunity:${category}:${words.join("-")}`;
}
