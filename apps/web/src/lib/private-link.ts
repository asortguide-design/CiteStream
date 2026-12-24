const SHARED_REPORT_PREFIX = "/r/";

/** The address itself is the key to these pages, so it must not reach search engines, caches or other sites. */
export const PRIVATE_LINK_HEADERS: Record<string, string> = {
	"X-Robots-Tag": "noindex, nofollow, noarchive",
	"Referrer-Policy": "no-referrer",
	"Cache-Control": "private, no-store",
};

export function isPrivateLink(pathname: string): boolean {
	return pathname.startsWith(SHARED_REPORT_PREFIX);
}
