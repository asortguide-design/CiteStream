import { LINK } from "@workspace/lib/content/formats";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { firstParagraph, GAP } from "@/lib/content-text";

export const pageMarkdown = (title: string, body: string) => `# ${title}\n\n${body.trim()}\n`;

/** Raw HTML in the source is dropped by the renderer, so what's copied is only what the preview shows. */
export async function bodyHtml(markdown: string): Promise<string> {
	const { renderToStaticMarkup } = await import("react-dom/server");
	return renderToStaticMarkup(<ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>);
}

export const pageHtml = (title: string, body: string) => bodyHtml(pageMarkdown(title, body));

const DESCRIPTION_CHARS = 155;

/** The opening paragraph as plain text, cut at a word to what search results show. */
export function pageDescription(body: string): string {
	const text = firstParagraph(body)
		.replace(GAP, "")
		.replace(LINK, "$2")
		.replace(/[*_`~]+/g, "")
		.replace(/\s+/g, " ")
		.trim();
	if (text.length <= DESCRIPTION_CHARS) return text;
	return `${text.slice(0, DESCRIPTION_CHARS).replace(/\s+\S*$/, "")}…`;
}

const escapeHtml = (text: string) =>
	text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A whole page, ready to upload to a site or to include from its template. */
export async function pageDocument(title: string, body: string, language: string): Promise<string> {
	return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(pageDescription(body))}">
</head>
<body>
<article>
${await pageHtml(title, body)}
</article>
</body>
</html>
`;
}

export const pageSlug = (title: string) =>
	title
		.toLowerCase()
		.match(/[\p{L}\p{M}\p{N}]+/gu)
		?.join("-")
		.slice(0, 80) || "draft";

/** Markdown with the front matter that Next.js, Astro, Hugo and Jekyll sites read. */
export function pageWithFrontMatter(title: string, body: string, date: string): string {
	// A JSON string is also a valid YAML one, whatever quotes or colons it holds.
	const fields = { title, description: pageDescription(body), slug: pageSlug(title) };
	const lines = Object.entries(fields).map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
	lines.push(`date: ${date}`);
	return `---\n${lines.join("\n")}\n---\n\n${body.trim()}\n`;
}

/** Pastes as formatted text into an editor and as source into a code field. */
export async function copyHtml(html: string): Promise<void> {
	const as = (type: string) => new Blob([html], { type });
	await navigator.clipboard.write([
		new ClipboardItem({ "text/html": as("text/html"), "text/plain": as("text/plain") }),
	]);
}

export function downloadFile(name: string, type: string, text: string): void {
	const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
	const link = document.createElement("a");
	link.href = url;
	link.download = name;
	link.click();
	URL.revokeObjectURL(url);
}
