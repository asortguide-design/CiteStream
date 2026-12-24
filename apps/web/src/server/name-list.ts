const SHOWN = 3;

/** What an activity entry is about when it covers several things: the first few by name, then a count. */
export function nameList(names: readonly string[]): string {
	const unique = [...new Set(names)];
	const shown = unique.slice(0, SHOWN).join(", ");
	return unique.length > SHOWN ? `${shown} +${unique.length - SHOWN}` : shown;
}
