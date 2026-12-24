import { IconPencil, IconTrash } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import type { Fact } from "@/components/trust/fact-dialogs";
import { pagePath } from "@/components/trust/format";
import { m } from "@/paraglide/messages";

const hostAndPath = (url: string) => {
	const path = pagePath(url);
	return `${new URL(url).host.replace(/^www\./, "")}${path === "/" ? "" : path}`;
};

export function FactsTable({
	facts,
	onEdit,
	onDelete,
}: {
	facts: Fact[];
	onEdit: (fact: Fact) => void;
	onDelete: (fact: Fact) => void;
}) {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead className="w-44 pl-4 max-md:hidden">{m.topic()}</TableHead>
					<TableHead className="max-md:pl-4">{m.whats_true()}</TableHead>
					<TableHead className="max-md:hidden">{m.source_page()}</TableHead>
					<TableHead className="w-20 pr-4">
						<span className="sr-only">{m.actions()}</span>
					</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{facts.map((fact) => (
					<TableRow key={fact.id}>
						<TableCell className="py-3 pl-4 align-top font-medium whitespace-normal max-md:hidden">
							{fact.topic}
						</TableCell>
						<TableCell className="max-w-xl py-3 align-top whitespace-normal text-pretty wrap-anywhere max-md:pl-4">
							<span className="block font-medium md:hidden">{fact.topic}</span>
							{fact.statement}
							{fact.sourceUrl && (
								<a
									href={fact.sourceUrl}
									target="_blank"
									rel="noopener noreferrer"
									className="mt-0.5 block text-xs text-muted-foreground hover:underline md:hidden"
								>
									{hostAndPath(fact.sourceUrl)}
								</a>
							)}
						</TableCell>
						<TableCell className="max-w-56 py-3 align-top max-md:hidden">
							{fact.sourceUrl ? (
								<a
									href={fact.sourceUrl}
									target="_blank"
									rel="noopener noreferrer"
									className="block truncate text-muted-foreground hover:text-foreground hover:underline"
								>
									{hostAndPath(fact.sourceUrl)}
								</a>
							) : (
								<span className="text-muted-foreground">{m.none()}</span>
							)}
						</TableCell>
						<TableCell className="py-1.5 pr-3 text-right align-top">
							<Button
								variant="ghost"
								size="icon"
								className="size-8"
								aria-label={m.edit_fact_named({ topic: fact.topic })}
								onClick={() => onEdit(fact)}
							>
								<IconPencil className="size-4" />
							</Button>
							<Button
								variant="ghost"
								size="icon"
								className="size-8"
								aria-label={m.delete_fact_named({ topic: fact.topic })}
								onClick={() => onDelete(fact)}
							>
								<IconTrash className="size-4" />
							</Button>
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}
