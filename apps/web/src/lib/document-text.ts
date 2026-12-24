/** Reads a document in the browser, so only its text is sent and a large PDF never meets the host's upload limit. */
export const DOCUMENT_TYPES = [".pdf", ".docx", ".txt", ".md"] as const;

const NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const decodeEntities = (xml: string) =>
	xml.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (match, hex?: string, decimal?: string, name?: string) => {
		if (hex) return String.fromCodePoint(Number.parseInt(hex, 16));
		if (decimal) return String.fromCodePoint(Number(decimal));
		return NAMED_ENTITIES[name ?? ""] ?? match;
	});

export function wordXmlText(xml: string): string {
	const text = xml
		.replace(/<w:(?:tab|br|cr)\b[^>]*>/g, " ")
		.replace(/<\/w:p>/g, "\n")
		.replace(/<w:instrText[\s\S]*?<\/w:instrText>/g, "")
		.replace(/<[^>]+>/g, "");
	return decodeEntities(text);
}

async function wordText(file: File): Promise<string> {
	const { strFromU8, unzipSync } = await import("fflate");
	const name = "word/document.xml";
	const files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (entry) => entry.name === name });
	return files[name] ? wordXmlText(strFromU8(files[name])) : "";
}

async function pdfText(file: File): Promise<string> {
	const { extractText, getDocumentProxy } = await import("unpdf");
	const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
	const { text } = await extractText(pdf, { mergePages: false });
	return text.join("\n\n");
}

/** Null for a kind of file that can't be read. An empty string is a file with no text in it, such as a scan. */
export async function documentText(file: File): Promise<string | null> {
	const type = DOCUMENT_TYPES.find((extension) => file.name.toLowerCase().endsWith(extension));
	if (!type) return null;
	const read = { ".pdf": pdfText, ".docx": wordText, ".txt": () => file.text(), ".md": () => file.text() }[type];
	return (await read(file)).trim();
}

export const documentTitle = (fileName: string) =>
	fileName
		.replace(/\.[^.]+$/, "")
		.replace(/[_\s]+/g, " ")
		.trim();
