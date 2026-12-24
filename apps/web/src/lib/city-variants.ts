export const MAX_CITIES = 20;
export const MAX_CITY_LENGTH = 80;

export interface CitySource {
	id: string;
	value: string;
}

export interface CityVariant {
	sourceId: string;
	city: string;
	value: string;
}

const same = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" }) === 0;

/** As typed, one per line or comma, without blanks or repeats. */
export function readCities(text: string): string[] {
	const cities: string[] = [];
	for (const part of text.split(/[\n,]/)) {
		const city = part.trim().replace(/\s+/g, " ").slice(0, MAX_CITY_LENGTH);
		if (city && !cities.some((other) => same(other, city))) cities.push(city);
	}
	return cities;
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mentions = (question: string, city: string) =>
	new RegExp(`(?<![\\p{L}\\p{N}])${escaped(city)}(?![\\p{L}\\p{N}])`, "iu").test(question);

/**
 * "best dentist?" becomes "best dentist in Jaipur?", unless it already names the city. A question in another
 * script gets the city after a comma, since "in" would be the only English word there.
 */
export function nameCity(question: string, city: string): string {
	if (mentions(question, city)) return question;
	const [, text, end] = question.trim().match(/^([\s\S]*?)([\s?？!.]*)$/) ?? [];
	if (!text) return question;
	if (!/\p{Script=Latin}/u.test(text)) return `${text}, ${city}${end}`;
	const near = /\bnear me$/i;
	return near.test(text) ? `${text.replace(near, `in ${city}`)}${end}` : `${text} in ${city}${end}`;
}

/** Every question in every city, leaving out those `taken` says are already asked there. */
export function cityVariants(
	sources: CitySource[],
	cities: string[],
	inWording: boolean,
	taken: (sourceId: string, city: string) => boolean = () => false,
): CityVariant[] {
	return sources.flatMap(({ id, value }) =>
		cities
			.filter((city) => !taken(id, city))
			.map((city) => ({ sourceId: id, city, value: inWording ? nameCity(value, city) : value })),
	);
}

export const cityKey = (groupId: string, city: string) => `${groupId} ${city.toLowerCase()}`;
