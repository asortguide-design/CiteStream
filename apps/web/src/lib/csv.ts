const FORMULA_START = /^[\s]*[=+\-@\t\r]/;
const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/;

export type CsvValue = string | number | boolean | null | undefined;

/** Spreadsheets run a cell that starts like a formula, so text from users, pages or AI answers is defused with a quote. */
function defuse(text: string): string {
	return FORMULA_START.test(text) && !PLAIN_NUMBER.test(text) ? `'${text}` : text;
}

function toCell(value: CsvValue): string {
	if (value === null || value === undefined) return "";
	const text = typeof value === "string" ? defuse(value) : String(value);
	return /[",;\r\n\t]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;
}

/** CSV text with a header row. Any cell that could run as a spreadsheet formula is escaped. */
export function toCsv(headers: string[], rows: CsvValue[][]): string {
	return [headers, ...rows].map((row) => row.map(toCell).join(",")).join("\r\n");
}

function detectDelimiter(text: string): string {
	const header = text.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, "");
	const counts = [",", ";", "\t"].map((mark) => ({ mark, count: header.split(mark).length }));
	return counts.reduce((best, next) => (next.count > best.count ? next : best)).mark;
}

class CsvReader {
	readonly rows: string[][] = [];
	private row: string[] = [];
	private cell = "";
	private quoted = false;

	constructor(
		private readonly text: string,
		private readonly delimiter: string,
	) {}

	private endCell() {
		this.row.push(this.cell);
		this.cell = "";
	}

	private endRow() {
		this.endCell();
		if (this.row.some((cell) => cell.trim() !== "")) this.rows.push(this.row);
		this.row = [];
	}

	private readQuoted(index: number): number {
		if (this.text[index] !== '"') this.cell += this.text[index];
		else if (this.text[index + 1] === '"') {
			this.cell += '"';
			return index + 1;
		} else this.quoted = false;
		return index;
	}

	private readPlain(index: number): number {
		const char = this.text[index];
		if (char === '"' && this.cell === "") this.quoted = true;
		else if (char === this.delimiter) this.endCell();
		else if (char === "\n") this.endRow();
		else if (char === "\r") {
			this.endRow();
			return this.text[index + 1] === "\n" ? index + 1 : index;
		} else this.cell += char;
		return index;
	}

	read(): string[][] {
		for (let index = 0; index < this.text.length; index++) {
			index = this.quoted ? this.readQuoted(index) : this.readPlain(index);
		}
		if (this.cell !== "" || this.row.length > 0) this.endRow();
		return this.rows;
	}
}

/**
 * Rows of cells, blank lines dropped. Reads comma, semicolon and tab files, since
 * Excel saves "CSV" with semicolons in many countries.
 */
export function parseCsv(text: string): string[][] {
	const clean = text.replace(/^\uFEFF/, "");
	return new CsvReader(clean, detectDelimiter(clean)).read();
}

/** Reverses the quote `toCsv` puts in front of formula-like text, so an exported file imports unchanged. */
export function fromCsvCell(cell: string): string {
	return cell.startsWith("'") && FORMULA_START.test(cell.slice(1)) ? cell.slice(1) : cell;
}

/** Starts a download in the browser. The BOM is what makes Excel read it as UTF-8. */
export function downloadCsv(filename: string, csv: string): void {
	const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
