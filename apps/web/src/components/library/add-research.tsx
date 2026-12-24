import { MAX_DOCUMENT_CHARS } from "@workspace/lib/library/limits";
import { Button } from "@workspace/ui/components/button";
import { Spinner } from "@workspace/ui/components/spinner";
import { Textarea } from "@workspace/ui/components/textarea";
import { useRef, useState } from "react";
import { Field } from "@/components/act/field";
import { Section } from "@/components/kit";
import { useLibraryWrites } from "@/hooks/use-library";
import { DOCUMENT_TYPES, documentText, documentTitle } from "@/lib/document-text";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";

/** The text of a file, or what's wrong with it. */
async function readFile(file: File): Promise<{ text: string } | { problem: string }> {
	const { name } = file;
	const text = await documentText(file).catch(() => undefined);
	if (text === undefined) return { problem: m.file_wouldnt_open({ name }) };
	if (text === null) return { problem: m.file_kind_not_read({ name }) };
	if (text === "") return { problem: m.file_has_no_text({ name }) };
	if (text.length > MAX_DOCUMENT_CHARS) return { problem: m.file_too_long({ name }) };
	return { text };
}

export function AddResearch() {
	const { add } = useLibraryWrites();
	const errorMessage = useWriteErrorMessage();
	const picker = useRef<HTMLInputElement>(null);
	const [links, setLinks] = useState("");
	const [busy, setBusy] = useState(false);
	const [added, setAdded] = useState(0);
	const [problems, setProblems] = useState<string[]>([]);

	/** One at a time, so one bad item doesn't lose the rest. Returns the items that weren't added. */
	const addEach = async <T,>(items: T[], addOne: (item: T) => Promise<string | null>): Promise<T[]> => {
		setBusy(true);
		setAdded(0);
		setProblems([]);
		const left: T[] = [];
		for (const item of items) {
			const problem = await addOne(item);
			if (problem === null) {
				setAdded((count) => count + 1);
			} else {
				left.push(item);
				setProblems((all) => [...all, problem]);
			}
		}
		setBusy(false);
		return left;
	};

	const save = async (name: string, document: Parameters<typeof add.mutateAsync>[0]) => {
		try {
			await add.mutateAsync(document);
			return null;
		} catch (error) {
			return m.couldnt_add_item({ name, reason: errorMessage(error, m.couldnt_be_added()) });
		}
	};

	const addFiles = (files: File[]) =>
		addEach(files, async (file) => {
			const read = await readFile(file);
			if ("problem" in read) return read.problem;
			return save(file.name, { title: documentTitle(file.name) || file.name, text: read.text });
		});

	const addLinks = async () => {
		const wanted = [...new Set(links.split(/\s+/).filter(Boolean))];
		const left = await addEach(wanted, async (link) =>
			/^https?:\/\//i.test(link) && URL.canParse(link) ? save(link, { url: link }) : m.not_a_link({ link }),
		);
		setLinks(left.join("\n"));
	};

	return (
		<Section title={m.add_research()}>
			<div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
				<div className="space-y-2">
					<input
						ref={picker}
						type="file"
						multiple
						hidden
						aria-label={m.add_files()}
						accept={DOCUMENT_TYPES.join(",")}
						onChange={(event) => {
							const files = [...(event.target.files ?? [])];
							event.target.value = "";
							addFiles(files);
						}}
					/>
					<Button onClick={() => picker.current?.click()} disabled={busy}>
						{busy && <Spinner className="size-3.5" />}
						{m.add_files()}
					</Button>
					<p className="text-sm text-pretty text-muted-foreground">{m.file_types_accepted()}</p>
				</div>
				<div className="space-y-2">
					<Field label={m.links_one_per_line()} help={m.links_help()}>
						{(id) => <Textarea id={id} rows={3} value={links} onChange={(event) => setLinks(event.target.value)} />}
					</Field>
					<Button variant="outline" onClick={addLinks} disabled={busy || !links.trim()}>
						{m.add_links()}
					</Button>
				</div>
			</div>
			<p role="status" className="mt-3 text-sm text-positive empty:hidden">
				{added > 0 && m.added_count_documents({ count: added })}
			</p>
			{problems.length > 0 && (
				<ul role="alert" className="mt-3 space-y-1 text-sm break-words text-negative">
					{problems.map((problem) => (
						<li key={problem}>{problem}</li>
					))}
				</ul>
			)}
		</Section>
	);
}
