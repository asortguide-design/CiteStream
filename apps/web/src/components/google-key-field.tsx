import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";
import { m } from "@/paraglide/messages";

export const linkTo = (href: string) => (children: React.ReactNode) => (
	<a href={href} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2">
		{children}
	</a>
);

/** The service account's address, so the reader can copy it into Google before they've even connected. */
export function emailIn(keyFile: string): string | null {
	return /"client_email"\s*:\s*"([^"\s]+@[^"\s]+)"/.exec(keyFile)?.[1] ?? null;
}

/** A service account's key, as the file Google gave or pasted from it. */
export function GoogleKeyField({ value, onChange }: { value: string; onChange: (keyFile: string) => void }) {
	return (
		<div className="space-y-2">
			<Label htmlFor="google-key">{m.key_file()}</Label>
			<input
				type="file"
				accept=".json,application/json"
				aria-label={m.choose_key_file()}
				className="block w-full rounded-md border text-sm file:mr-3 file:cursor-pointer file:border-0 file:border-r file:bg-muted file:px-3 file:py-2 file:text-sm file:font-medium"
				onChange={async (e) => {
					const file = e.target.files?.[0];
					if (file && file.size < 20_000) onChange(await file.text());
				}}
			/>
			<Textarea
				id="google-key"
				required
				rows={3}
				spellCheck={false}
				autoComplete="off"
				placeholder={m.or_paste_key_file()}
				className="max-h-32 font-mono text-xs"
				value={value}
				onChange={(e) => onChange(e.target.value)}
			/>
			<p className="text-xs text-pretty text-muted-foreground">{m.key_is_encrypted()}</p>
		</div>
	);
}
