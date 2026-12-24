import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export const pageMarkdown = (title: string, body: string) => `# ${title}\n\n${body.trim()}\n`;

/** Raw HTML in the source is dropped by the renderer, so what's copied is only what the preview shows. */
export async function pageHtml(title: string, body: string): Promise<string> {
	const { renderToStaticMarkup } = await import("react-dom/server");
	return renderToStaticMarkup(<ReactMarkdown remarkPlugins={[remarkGfm]}>{pageMarkdown(title, body)}</ReactMarkdown>);
}

/** Pastes as formatted text into an editor and as source into a code field. */
export async function copyHtml(html: string): Promise<void> {
	const as = (type: string) => new Blob([html], { type });
	await navigator.clipboard.write([
		new ClipboardItem({ "text/html": as("text/html"), "text/plain": as("text/plain") }),
	]);
}

export function downloadMarkdown(title: string, markdown: string): void {
	const name =
		title
			.toLowerCase()
			.match(/[\p{L}\p{M}\p{N}]+/gu)
			?.join("-")
			.slice(0, 80) || "draft";
	const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = `${name}.md`;
	link.click();
	URL.revokeObjectURL(url);
}
