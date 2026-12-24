export const WORDPRESS_TYPES = ["posts", "pages"] as const;
export type WordpressType = (typeof WORDPRESS_TYPES)[number];

/**
 * The site's address from whatever was pasted, such as its dashboard's. Null unless it's https, because
 * the password travels with every request.
 */
export function wordpressSiteUrl(input: string): string | null {
	const text = input.trim();
	const candidate = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`;
	if (!URL.canParse(candidate)) return null;
	const { protocol, host, pathname, username, password } = new URL(candidate);
	if (protocol !== "https:" || username || password || !host.includes(".")) return null;
	const path = pathname.replace(/\/(wp-admin|wp-login\.php|wp-json)(\/.*)?$/i, "").replace(/\/+$/, "");
	return `https://${host}${path}`;
}

export const wordpressEditUrl = (siteUrl: string, id: number) => `${siteUrl}/wp-admin/post.php?post=${id}&action=edit`;

export const wordpressProfileUrl = (siteUrl: string) => `${siteUrl}/wp-admin/profile.php#application-passwords-section`;
