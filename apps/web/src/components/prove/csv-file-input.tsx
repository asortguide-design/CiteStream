import { Label } from "@workspace/ui/components/label";
import { useId } from "react";
import { m } from "@/paraglide/messages";

const MAX_BYTES = 5_000_000;

/** Reads the file in the browser; nothing is sent until the reader has seen what's in it. */
export function CsvFileInput({ onText, onTooBig }: { onText: (text: string) => void; onTooBig: () => void }) {
	const id = useId();
	return (
		<div className="space-y-2">
			<Label htmlFor={id}>{m.csv_file()}</Label>
			<input
				id={id}
				type="file"
				accept=".csv,.tsv,.txt,text/csv"
				className="block w-full rounded-md border text-sm file:mr-3 file:cursor-pointer file:border-0 file:border-r file:bg-muted file:px-3 file:py-2 file:text-sm file:font-medium"
				onChange={async (e) => {
					const file = e.target.files?.[0];
					if (!file) return;
					if (file.size > MAX_BYTES) onTooBig();
					else onText(await file.text());
				}}
			/>
		</div>
	);
}
