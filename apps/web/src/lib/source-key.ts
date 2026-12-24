const TRACKING = /^(utm_|srsltid$|gclid$|fbclid$)/;

/** The same page however an answer linked to it: no scheme, `www.`, fragment, tracking or trailing slash. */
export function sourceKey(url: string): string {
	if (!URL.canParse(url)) return url;
	const { hostname, pathname, searchParams } = new URL(url);
	const query = [...searchParams].filter(([name]) => !TRACKING.test(name));
	const search = query.length > 0 ? `?${new URLSearchParams(query)}` : "";
	return `${hostname.replace(/^www\./, "")}${pathname.replace(/\/+$/, "")}${search}`;
}
