import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { documentText, documentTitle, wordXmlText } from "@/lib/document-text";

const word = (xml: string) => new File([zipSync({ "word/document.xml": strToU8(xml) }) as BlobPart], "Study.DOCX");

/** A one-page PDF saying `text`, or with no text at all, as a scan has. */
function pdf(text: string): File {
	const stream = text ? `BT /F1 24 Tf 72 700 Td (${text}) Tj ET` : "";
	const objects = [
		"<</Type/Catalog/Pages 2 0 R>>",
		"<</Type/Pages/Kids[3 0 R]/Count 1>>",
		"<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
		`<</Length ${stream.length}>>stream\n${stream}\nendstream`,
		"<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
	];
	let body = "%PDF-1.4\n";
	const offsets = objects.map((object, i) => {
		const at = body.length;
		body += `${i + 1} 0 obj${object}endobj\n`;
		return `${String(at).padStart(10, "0")} 00000 n \n`;
	});
	const xref = body.length;
	body += `xref\n0 6\n0000000000 65535 f \n${offsets.join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
	return new File([body], "patent.pdf");
}

describe("documentText", () => {
	it("reads the text of a PDF", async () => {
		expect(await documentText(pdf("Pages that answer first"))).toBe("Pages that answer first");
	});

	it("finds no text in a scan", async () => {
		expect(await documentText(pdf(""))).toBe("");
	});

	it("reads a Word document, one line per paragraph", async () => {
		const xml =
			"<w:p><w:r><w:t>Q&amp;A pages</w:t></w:r></w:p><w:p><w:r><w:t>win</w:t><w:tab/><w:t>&#8377;</w:t></w:r></w:p>";
		expect(await documentText(word(xml))).toBe("Q&A pages\nwin ₹");
	});

	it("reads plain text, and refuses other files", async () => {
		expect(await documentText(new File(["  notes "], "a.md"))).toBe("notes");
		expect(await documentText(new File(["x"], "a.png"))).toBeNull();
	});
});

it("leaves field codes out of Word text", () => {
	expect(wordXmlText("<w:instrText>PAGEREF x</w:instrText><w:t>Real</w:t>")).toBe("Real");
});

it("names a document after its file", () => {
	expect(documentTitle("US_1234 ranking.v2.pdf")).toBe("US 1234 ranking.v2");
});
