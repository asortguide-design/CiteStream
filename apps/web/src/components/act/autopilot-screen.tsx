import { IconPlus, IconX } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { MAX_PAGES_PER_DAY, type PlannedStatus } from "@workspace/lib/content/formats";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Switch } from "@workspace/ui/components/switch";
import { type ReactNode, useState } from "react";
import { AddPagesDialog } from "@/components/act/add-pages-dialog";
import { FormError } from "@/components/act/confirm-dialog";
import { SelectField } from "@/components/act/field";
import { FORMAT_LABELS, formatDay, STATUS_LABELS } from "@/components/act/labels";
import { WordpressConnectDialog } from "@/components/act/wordpress-connect-dialog";
import { LoadFailed, Pill, Section, type Tone } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/prove/confirm-dialog";
import {
	type SettingsChange,
	useAutopilot,
	useAutopilotWrites,
	useWordpress,
	useWordpressWrites,
} from "@/hooks/use-autopilot";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useBrandParams } from "@/hooks/use-route-params";
import { dateFormatter } from "@/lib/date-formatter";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { Autopilot, PlannedPageSummary } from "@/server/autopilot-core";

const STATUS: Record<Exclude<PlannedStatus, "done">, { label: () => string; tone: Tone }> = {
	queued: { label: m.page_queued, tone: "neutral" },
	writing: { label: m.page_writing, tone: "caution" },
	failed: { label: m.page_failed, tone: "negative" },
};

/** The plan's day turns over at midnight UTC, shown on the reader's own clock. */
const dayStart = () => dateFormatter({ hour: "numeric", minute: "2-digit" }).format(new Date(Date.UTC(2026, 0, 1)));

function SwitchTitle({ label, on, onTurn }: { label: string; on: boolean; onTurn: (on: boolean) => void }) {
	return (
		<span className="flex items-center gap-2.5">
			<Switch aria-label={label} checked={on} onCheckedChange={onTurn} />
			{label}
		</span>
	);
}

function PageRow({ page, children }: { page: PlannedPageSummary; children: ReactNode }) {
	return (
		<li className="flex items-center gap-3 px-4 py-2.5 text-sm">
			<div className="min-w-0 flex-1">
				<p className="font-medium text-pretty">{page.question ?? m.question_deleted()}</p>
				<p className="mt-0.5 text-xs text-muted-foreground">
					{FORMAT_LABELS[page.format]()}
					{page.fromSignal && ` · ${m.from_a_signal()}`}
				</p>
			</div>
			{children}
		</li>
	);
}

function WaitingRow({ page }: { page: PlannedPageSummary }) {
	const { remove, retry } = useAutopilotWrites();
	const { label, tone } = STATUS[page.status as Exclude<PlannedStatus, "done">];
	const question = page.question ?? m.question_deleted();
	return (
		<PageRow page={page}>
			<Pill tone={tone}>{label()}</Pill>
			{page.status === "failed" && (
				<Button variant="outline" size="sm" onClick={() => retry.mutate(page.id)} disabled={retry.isPending}>
					{m.try_again()}
				</Button>
			)}
			{page.status !== "writing" && (
				<Button
					variant="ghost"
					size="icon"
					aria-label={m.remove_from_plan({ question })}
					onClick={() => remove.mutate(page.id)}
					disabled={remove.isPending}
				>
					<IconX />
				</Button>
			)}
		</PageRow>
	);
}

function WrittenRow({ page }: { page: PlannedPageSummary }) {
	const params = useBrandParams();
	if (!page.draft) return null;
	return (
		<li className="px-4 py-2.5 text-sm">
			<Link
				to="/app/org/$org/brand/$brand/content"
				params={params}
				search={{ draft: page.draft.id }}
				className="font-medium text-pretty hover:underline"
			>
				{page.draft.title}
			</Link>
			<p className="mt-0.5 text-xs text-pretty text-muted-foreground">{page.question}</p>
		</li>
	);
}

function DailyPlan({
	autopilot,
	settings,
	onChange,
}: {
	autopilot: Autopilot;
	settings: Autopilot["settings"];
	onChange: (change: SettingsChange) => void;
}) {
	const [adding, setAdding] = useState(false);
	const { waiting, written, startedToday } = autopilot;
	const { planOn, pagesPerDay } = settings;
	const queued = waiting.filter((page) => page.status !== "failed").length;
	const next =
		startedToday < pagesPerDay ? m.pages_start_soon({ time: dayStart() }) : m.todays_pages_done({ time: dayStart() });
	return (
		<Section
			title={<SwitchTitle label={m.daily_plan()} on={planOn} onTurn={(on) => onChange({ planOn: on })} />}
			description={m.daily_plan_detail()}
			flush
		>
			<div className="flex flex-wrap items-end gap-x-4 gap-y-3 px-4 pb-4">
				<SelectField
					label={m.pages_per_day()}
					className="w-28"
					value={String(pagesPerDay)}
					options={Array.from({ length: MAX_PAGES_PER_DAY }, (_, index) => ({
						value: String(index + 1),
						label: String(index + 1),
					}))}
					onChange={(value) => onChange({ pagesPerDay: Number(value) })}
				/>
				<Button onClick={() => setAdding(true)}>
					<IconPlus />
					{m.add_pages()}
				</Button>
				<p className="min-w-0 flex-1 basis-52 text-sm text-pretty text-muted-foreground">
					{planOn ? (
						<>
							{m.pages_started_today({ started: startedToday, max: pagesPerDay })}
							{queued > 0 && <span className="block">{next}</span>}
						</>
					) : (
						m.plan_paused()
					)}
				</p>
			</div>
			{waiting.length === 0 ? (
				<div className="border-t px-4 py-5 text-sm">
					<p className="font-medium">{m.nothing_planned()}</p>
					<p className="mt-0.5 text-pretty text-muted-foreground">{m.nothing_planned_detail()}</p>
				</div>
			) : (
				<>
					<h3 className="border-t bg-muted/50 px-4 py-1.5 text-sm font-medium">{m.up_next()}</h3>
					<ol className="max-h-[28rem] divide-y overflow-y-auto border-t">
						{waiting.map((page) => (
							<WaitingRow key={page.id} page={page} />
						))}
					</ol>
				</>
			)}
			{written.length > 0 && (
				<>
					<h3 className="border-t bg-muted/50 px-4 py-1.5 text-sm font-medium">{m.recently_written()}</h3>
					<ul className="divide-y border-t">
						{written.map((page) => (
							<WrittenRow key={page.id} page={page} />
						))}
					</ul>
				</>
			)}
			{adding && <AddPagesDialog waiting={queued} pagesPerDay={pagesPerDay} onClose={() => setAdding(false)} />}
		</Section>
	);
}

function Signals({
	autopilot,
	settings,
	onChange,
}: {
	autopilot: Autopilot;
	settings: Autopilot["settings"];
	onChange: (change: SettingsChange) => void;
}) {
	const params = useBrandParams();
	const { signalsOn, signalDrafts } = settings;
	const { signals } = autopilot;
	return (
		<Section
			title={<SwitchTitle label={m.signals()} on={signalsOn} onTurn={(on) => onChange({ signalsOn: on })} />}
			description={m.signals_detail()}
			flush
		>
			<label htmlFor="signal-drafts" className="flex cursor-pointer items-start gap-2.5 px-4 pb-4 text-sm">
				<Checkbox
					id="signal-drafts"
					className="mt-0.5"
					checked={signalDrafts}
					disabled={!signalsOn}
					onCheckedChange={(checked) => onChange({ signalDrafts: checked })}
				/>
				<span className="text-pretty">
					<span className="font-medium">{m.signal_drafts()}</span>
					<span className="block text-muted-foreground">{m.signal_drafts_detail()}</span>
				</span>
			</label>
			{signals.length === 0 ? (
				<p className="border-t px-4 py-4 text-sm text-pretty text-muted-foreground">
					{signalsOn ? m.signals_none_yet() : m.signals_off()}
				</p>
			) : (
				<ul className="divide-y border-t">
					{signals.map((signal) => (
						<li key={signal.id} className="px-4 py-2.5 text-sm">
							<div className="flex items-start justify-between gap-3">
								<Link
									to="/app/org/$org/brand/$brand/actions"
									params={params}
									search={{ action: signal.id }}
									className="font-medium text-pretty hover:underline"
								>
									{signal.title}
								</Link>
								<Pill tone={signal.status === "done" ? "positive" : "neutral"}>{STATUS_LABELS[signal.status]()}</Pill>
							</div>
							<p className="mt-0.5 text-pretty text-muted-foreground">
								{signal.detail} {formatDay(signal.createdAt)}
							</p>
						</li>
					))}
				</ul>
			)}
		</Section>
	);
}

function Wordpress() {
	const { data } = useWordpress();
	const { disconnect } = useWordpressWrites();
	const { data: brand } = useBrand(useBrandId());
	const [dialog, setDialog] = useState<"connect" | "disconnect" | null>(null);
	if (!data) return <Skeleton className="h-40" />;
	const { site, canConnect } = data;
	return (
		<Section title={m.wordpress()} description={m.wordpress_detail()}>
			{site ? (
				<div className="flex flex-wrap items-center justify-between gap-3 text-sm">
					<p className="min-w-0 font-medium break-words">
						{m.wordpress_connected({ site: site.siteUrl.replace("https://", "") })}
						<span className="block font-normal text-muted-foreground">
							{m.wordpress_signed_in({ username: site.username })} ·{" "}
							{site.postType === "pages" ? m.wp_arrives_as_pages() : m.wp_arrives_as_posts()}
						</span>
					</p>
					<Button variant="ghost" size="sm" onClick={() => setDialog("disconnect")}>
						{m.disconnect()}
					</Button>
				</div>
			) : (
				<div className="space-y-3 text-sm">
					{!canConnect && <p className="text-pretty text-muted-foreground">{m.encryption_key_needed()}</p>}
					<Button variant="outline" onClick={() => setDialog("connect")} disabled={!canConnect}>
						{m.connect_wordpress()}
					</Button>
				</div>
			)}
			<p className="mt-4 border-t pt-4 text-sm text-pretty text-muted-foreground">{m.other_sites_detail()}</p>
			{dialog === "connect" && (
				<WordpressConnectDialog website={brand?.website ?? ""} onClose={() => setDialog(null)} />
			)}
			<ConfirmDialog
				open={dialog === "disconnect"}
				onOpenChange={() => setDialog(null)}
				title={m.disconnect_wordpress()}
				description={m.disconnect_wordpress_detail()}
				confirmLabel={m.disconnect()}
				onConfirm={() => disconnect.mutateAsync()}
			/>
		</Section>
	);
}

function Panels({ autopilot }: { autopilot: Autopilot }) {
	const { save } = useAutopilotWrites();
	const errorMessage = useWriteErrorMessage();
	// What was just changed shows at once; the saved settings take over when they arrive.
	const settings = { ...autopilot.settings, ...(save.isPending ? save.variables : {}) };
	return (
		<div className="space-y-5">
			<FormError message={save.error && errorMessage(save.error, m.that_didnt_work())} />
			<div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<DailyPlan autopilot={autopilot} settings={settings} onChange={save.mutate} />
				<div className="grid gap-5">
					<Signals autopilot={autopilot} settings={settings} onChange={save.mutate} />
					<Wordpress />
				</div>
			</div>
		</div>
	);
}

export function AutopilotScreen() {
	const { data, isError, refetch } = useAutopilot();
	return (
		<PageHeader title={m.autopilot()} subtitle={m.autopilot_subtitle()}>
			{data ? (
				<Panels autopilot={data} />
			) : isError ? (
				<LoadFailed onRetry={() => refetch()} />
			) : (
				<Skeleton className="h-96" aria-busy="true" />
			)}
		</PageHeader>
	);
}
