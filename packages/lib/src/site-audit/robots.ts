interface Rule {
	allow: boolean;
	pattern: string;
}

interface Group {
	agents: string[];
	rules: Rule[];
}

export interface Robots {
	groups: Group[];
	sitemaps: string[];
}

const UNRESERVED = /[A-Za-z0-9\-._~]/;

/** One spelling per path, so `/caf%c3%a9` and `/café` are compared as the same thing. */
function normalizePath(path: string): string {
	return path
		.replace(/[^\x21-\x7e]/gu, (char) => {
			try {
				return encodeURIComponent(char);
			} catch {
				return char;
			}
		})
		.replace(/%([0-9a-f]{2})/gi, (escaped, hex: string) => {
			const char = String.fromCharCode(Number.parseInt(hex, 16));
			return UNRESERVED.test(char) ? char : escaped.toUpperCase();
		});
}

function splitLine(raw: string): [field: string, value: string] | null {
	const line = raw.split("#", 1)[0];
	const colon = line.indexOf(":");
	if (colon === -1) return null;
	return [line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()];
}

const agentToken = (value: string) => (value === "*" ? "*" : (value.match(/^[a-z_-]+/i)?.[0] ?? "").toLowerCase());

/** A `User-agent` line after a rule starts a new group; one after another agent joins it. */
function groupForAgent(robots: Robots): Group {
	const current = robots.groups.at(-1);
	if (current && current.rules.length === 0) return current;
	const group: Group = { agents: [], rules: [] };
	robots.groups.push(group);
	return group;
}

/** RFC 9309: agents listed together share the rules under them, and a crawler named in several groups obeys them all. */
export function parseRobots(text: string): Robots {
	const robots: Robots = { groups: [], sitemaps: [] };
	for (const raw of text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/)) {
		const [field, value] = splitLine(raw) ?? ["", ""];
		if (field === "sitemap" && value) robots.sitemaps.push(value);
		if (field === "user-agent") groupForAgent(robots).agents.push(agentToken(value));
		if (field === "allow" || field === "disallow") {
			robots.groups.at(-1)?.rules.push({ allow: field === "allow", pattern: normalizePath(value) });
		}
	}
	return robots;
}

function rulesFor(robots: Robots, token: string): Rule[] {
	const wanted = token.toLowerCase();
	const own = robots.groups.filter((group) => group.agents.includes(wanted));
	const groups = own.length > 0 ? own : robots.groups.filter((group) => group.agents.includes("*"));
	return groups.flatMap((group) => group.rules);
}

/** `*` matches anything and a final `$` pins the end. Walks the parts in order, so no pattern can make it slow. */
function matches(pattern: string, path: string): boolean {
	const anchored = pattern.endsWith("$");
	const parts = (anchored ? pattern.slice(0, -1) : pattern).split("*");
	if (!path.startsWith(parts[0])) return false;
	if (parts.length === 1) return !anchored || path.length === parts[0].length;

	let at = parts[0].length;
	const last = parts.pop() as string;
	for (const part of parts.slice(1)) {
		const found = path.indexOf(part, at);
		if (found === -1) return false;
		at = found + part.length;
	}
	if (!anchored) return path.indexOf(last, at) !== -1;
	return path.length - last.length >= at && path.endsWith(last);
}

/** The longest matching rule wins, and Allow wins a tie. `path` includes the query string. */
export function isAllowed(robots: Robots, token: string, path: string): boolean {
	const target = normalizePath(path || "/");
	if (target === "/robots.txt") return true;
	let best: Rule | null = null;
	for (const rule of rulesFor(robots, token)) {
		if (rule.pattern === "" || !matches(rule.pattern, target)) continue;
		const longer = !best || rule.pattern.length > best.pattern.length;
		const tied = best?.pattern.length === rule.pattern.length;
		if (longer || (tied && rule.allow)) best = rule;
	}
	return best?.allow ?? true;
}
