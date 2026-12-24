import { Button } from "@workspace/ui/components/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { formatDay, formatRate, OUTREACH_LABELS } from "@/components/act/labels";
import { EmptyState, LoadFailed, Marked, Section } from "@/components/kit";
import { useSetTargetStatus, useTargets } from "@/hooks/use-outreach";
import type { Lift } from "@/lib/lift";
import { OUTREACH_STATUSES, type OutreachStatus } from "@/lib/outreach-board";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { Target } from "@/server/outreach-core";

function StatusSelect({
	target,
	onChange,
}: {
	target: Target;
	onChange: (target: Target, status: OutreachStatus) => void;
}) {
	return (
		<Select
			items={OUTREACH_STATUSES.map((value) => ({ value, label: OUTREACH_LABELS[value]() }))}
			value={target.status}
			onValueChange={(status) => status && onChange(target, status)}
		>
			<SelectTrigger
				size="sm"
				className="w-32"
				aria-label={m.status_for_title({ title: target.pageTitle ?? target.domain })}
			>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{OUTREACH_STATUSES.map((status) => (
					<SelectItem key={status} value={status}>
						{OUTREACH_LABELS[status]()}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

/** Named-you rate in answers quoting the page; marked once the page is won and the rate has really risen. */
function Standing({ standing, won }: { standing: Lift; won: boolean }) {
	if (standing.kind === "too-early" || standing.kind === "no-prompts") return m.too_early();
	if (standing.kind === "no-baseline") {
		return standing.since === null ? m.too_early() : formatRate(standing.since);
	}
	const since = formatRate(standing.since);
	return (
		<>
			<span className="font-medium text-foreground">{won ? <Marked>{since}</Marked> : since}</span>{" "}
			{m.was_rate_before({ before: formatRate(standing.before) })}
		</>
	);
}

export function Pipeline({ onOpen, onBrowse }: { onOpen: (id: string) => void; onBrowse: () => void }) {
	const { data: targets, error, refetch } = useTargets();
	const { mutate: setStatus } = useSetTargetStatus();
	const errorMessage = useWriteErrorMessage();
	const [statusError, setStatusError] = useState<string | null>(null);
	const [announcement, setAnnouncement] = useState("");
	if (!targets) {
		return error ? <LoadFailed onRetry={() => refetch()} /> : <Skeleton className="h-80 w-full rounded-lg" />;
	}
	if (targets.length === 0) {
		return (
			<EmptyState
				title={m.pipeline_empty()}
				action={
					<Button variant="outline" onClick={onBrowse}>
						{m.see_pages_to_win()}
					</Button>
				}
			>
				{m.pipeline_empty_detail()}
			</EmptyState>
		);
	}

	const change = (target: Target, status: OutreachStatus) => {
		setStatusError(null);
		setStatus(
			{ targetId: target.id, status },
			{
				onSuccess: () =>
					setAnnouncement(
						m.new_status_saved({ title: target.pageTitle ?? target.domain, status: OUTREACH_LABELS[status]() }),
					),
				onError: (cause) => setStatusError(errorMessage(cause, m.couldnt_change_status())),
			},
		);
	};
	const ordered = [...targets].sort(
		(a, b) => OUTREACH_STATUSES.indexOf(a.status) - OUTREACH_STATUSES.indexOf(b.status),
	);

	return (
		<div className="space-y-3">
			<FormError message={statusError} />
			<p role="status" className="sr-only">
				{announcement}
			</p>
			<Section flush>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead className="pl-4">{m.page()}</TableHead>
							<TableHead>{m.status()}</TableHead>
							<TableHead>{m.contact()}</TableHead>
							<TableHead>{m.last_contacted()}</TableHead>
							<TableHead className="pr-4">{m.you_named_when_quoted()}</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{ordered.map((target) => (
							<TableRow key={target.id}>
								<TableCell className="w-full min-w-56 py-3 pl-4 whitespace-normal">
									<button
										type="button"
										onClick={() => onOpen(target.id)}
										className="text-left font-medium text-pretty hover:underline"
									>
										{target.pageTitle ?? target.domain}
									</button>
									<p className="mt-0.5 text-xs text-muted-foreground">{target.domain}</p>
								</TableCell>
								<TableCell>
									<StatusSelect target={target} onChange={change} />
								</TableCell>
								<TableCell className={cn(!target.contactName && !target.contactEmail && "text-muted-foreground")}>
									{target.contactName ?? target.contactEmail ?? m.no_contact_yet()}
								</TableCell>
								<TableCell className="text-muted-foreground">
									{target.lastContactedAt ? formatDay(target.lastContactedAt) : m.not_yet()}
								</TableCell>
								<TableCell className="pr-4 text-muted-foreground">
									<Standing standing={target.standing} won={target.status === "won"} />
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</Section>
			<p className="text-xs text-pretty text-muted-foreground">{m.you_named_when_quoted_detail()}</p>
		</div>
	);
}
