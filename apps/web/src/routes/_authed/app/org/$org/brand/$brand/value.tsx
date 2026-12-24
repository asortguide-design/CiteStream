import { IconCoins } from "@tabler/icons-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import { useState } from "react";
import { EmptyState, FigureRow, LoadFailed, Section } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { ValueImportDialog } from "@/components/prove/value-import-dialog";
import { ValueTable } from "@/components/prove/value-table";
import { WriteErrorMessage } from "@/components/write-error-message";
import { usePromptValues, usePromptValueWrites } from "@/hooks/use-prompt-value";
import { downloadCsv } from "@/lib/csv";
import { CURRENCIES, type Currency, currencyName, formatMoney } from "@/lib/money";
import { parseAmount, valuesToCsv, valueTable } from "@/lib/prompt-value";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/value")({
	staticData: { crumb: m.prompt_value },
	head: pageHead({ description: m.prompt_value_description }),
	component: ValuePage,
});

type ValueData = NonNullable<ReturnType<typeof usePromptValues>["data"]>;

const asPercent = (rate: number) => String(Number((rate * 100).toFixed(2)));

function SettingsForm({ settings }: { settings: ValueData["settings"] }) {
	const [currency, setCurrency] = useState(settings.currency);
	const [clickRate, setClickRate] = useState(() => asPercent(settings.clickRate));
	const { settings: save } = usePromptValueWrites();
	const writeError = useWriteErrorMessage();
	const percent = parseAmount(clickRate.replace("%", ""));
	const valid = percent !== null && percent <= 100;
	const changed = currency !== settings.currency || clickRate !== asPercent(settings.clickRate) || !settings.saved;
	const names = Object.fromEntries(CURRENCIES.map((code) => [code, `${currencyName(code)} (${code})`]));

	return (
		<form
			className="flex flex-wrap items-end gap-3"
			onSubmit={(e) => {
				e.preventDefault();
				if (valid) save.mutate({ currency: currency as Currency, clickRate: percent / 100 });
			}}
		>
			<div className="grid gap-1.5">
				<Label htmlFor="value-currency">{m.currency()}</Label>
				<Select items={names} value={currency} onValueChange={(value) => setCurrency(value as string)}>
					<SelectTrigger id="value-currency" className="w-60">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{CURRENCIES.map((code) => (
							<SelectItem key={code} value={code}>
								{names[code]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<div className="grid gap-1.5">
				<Label htmlFor="value-click-rate">{m.click_rate_percent()}</Label>
				<Input
					id="value-click-rate"
					inputMode="decimal"
					className="w-32"
					aria-invalid={!valid || undefined}
					value={clickRate}
					onChange={(e) => setClickRate(e.target.value)}
				/>
			</div>
			<Button type="submit" variant="outline" disabled={!valid || !changed || save.isPending}>
				{save.isPending && <Spinner />}
				{m.save()}
			</Button>
			<p role="status" className="basis-full text-sm empty:hidden">
				{!valid && <span className="text-negative">{m.click_rate_between()}</span>}
				{save.isError && (
					<span className="text-negative">
						<WriteErrorMessage message={writeError(save.error, m.that_didnt_work())} />
					</span>
				)}
				{save.isSuccess && !changed && <span className="text-positive">{m.saved_short()}</span>}
			</p>
		</form>
	);
}

function HowItWorks({ settings }: { settings: ValueData["settings"] }) {
	return (
		<Section title={m.how_its_worked_out()}>
			<div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
				<div className="space-y-2 text-sm">
					<p className="font-medium text-pretty">{m.value_formula()}</p>
					<p className="text-pretty text-muted-foreground">
						{m.value_formula_example({
							amount: formatMoney(1000 * 0.4 * 0.05 * 20, settings.currency, { whole: true }),
							perVisit: formatMoney(20, settings.currency, { whole: true }),
						})}
					</p>
					<p className="text-pretty text-muted-foreground">{m.value_not_revenue()}</p>
				</div>
				<div className="space-y-3">
					<SettingsForm key={`${settings.currency}-${settings.clickRate}`} settings={settings} />
					<p className="text-sm text-pretty text-muted-foreground">{m.click_rate_meaning()}</p>
				</div>
			</div>
		</Section>
	);
}

function ValueContent({ data, version, message }: { data: ValueData; version: number; message: React.ReactNode }) {
	const { rows, totals } = valueTable(data.rows, data.settings.clickRate);
	const { currency } = data.settings;
	const money = (value: number) => (totals.valued > 0 ? formatMoney(value, currency, { whole: true }) : m.not_set());
	return (
		<div className="space-y-6">
			{message}
			<FigureRow
				figures={[
					{
						label: m.worth_now(),
						value: money(totals.worth),
						note: m.estimate_not_revenue(),
						marked: totals.valued > 0,
					},
					{ label: m.still_on_the_table(), value: money(totals.missed), note: m.from_answers_without_you() },
					{
						label: m.questions_valued(),
						value: m.valued_of_total({ valued: totals.valued, total: rows.length }),
						note: totals.estimated > 0 ? m.count_are_ai_estimates({ count: totals.estimated }) : undefined,
					},
				]}
			/>
			<ValueTable key={version} rows={rows} totals={totals} currency={currency} />
			<HowItWorks settings={data.settings} />
		</div>
	);
}

const GOOD_NEWS = "rounded-md bg-positive-soft px-3 py-2 text-sm text-positive";

function Outcome({
	estimate,
	imported,
}: {
	estimate: ReturnType<typeof usePromptValueWrites>["estimate"];
	imported: number | null;
}) {
	const writeError = useWriteErrorMessage();
	if (estimate.isPending) {
		return (
			<p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
				<Spinner /> {m.estimating_values()}
			</p>
		);
	}
	if (estimate.isError) {
		return (
			<p role="alert" className="rounded-md bg-negative-soft px-3 py-2 text-sm text-negative">
				<WriteErrorMessage message={writeError(estimate.error, m.estimate_failed())} />
			</p>
		);
	}
	if (estimate.data) {
		return (
			<p role="status" className={GOOD_NEWS}>
				{m.estimates_added({ count: estimate.data.saved })}
				{estimate.data.left > 0 && ` ${m.estimates_left({ count: estimate.data.left })}`}
			</p>
		);
	}
	if (imported === null) return null;
	return (
		<p role="status" className={GOOD_NEWS}>
			{m.values_imported({ count: imported })}
		</p>
	);
}

function ValuePage() {
	const params = Route.useParams();
	const values = usePromptValues();
	const { estimate } = usePromptValueWrites();
	const [importing, setImporting] = useState(false);
	const [imported, setImported] = useState<number | null>(null);
	const [version, setVersion] = useState(0);
	const { data } = values;
	const open = data?.rows.filter((row) => !row.inputs).length ?? 0;

	const actions = data && data.rows.length > 0 && (
		<div className="flex max-w-[calc(100vw-2rem)] flex-wrap gap-2">
			<Button variant="outline" onClick={() => downloadCsv(`prompt-value-${params.brand}.csv`, valuesToCsv(data.rows))}>
				{m.export_csv()}
			</Button>
			<Button variant="outline" onClick={() => setImporting(true)}>
				{m.import_csv()}
			</Button>
			{open > 0 && (
				<Button
					disabled={estimate.isPending}
					onClick={() => {
						setImported(null);
						estimate.mutate(undefined, { onSuccess: () => setVersion((v) => v + 1) });
					}}
				>
					{m.estimate_for_me()}
				</Button>
			)}
		</div>
	);

	return (
		<PageHeader title={m.prompt_value()} subtitle={m.prompt_value_description()} actions={actions || undefined}>
			{values.isError && !data ? (
				<LoadFailed onRetry={() => values.refetch()} />
			) : !data ? (
				<div className="space-y-6">
					<Skeleton className="h-24 w-full" />
					<Skeleton className="h-96 w-full" />
				</div>
			) : data.rows.length === 0 ? (
				<EmptyState
					icon={IconCoins}
					title={m.no_questions_tracked_yet()}
					action={
						<Link to="/app/org/$org/brand/$brand/settings/prompts" params={params} className={buttonVariants()}>
							{m.add_questions()}
						</Link>
					}
				>
					{m.no_questions_tracked_detail()}
				</EmptyState>
			) : (
				<>
					<ValueContent data={data} version={version} message={<Outcome estimate={estimate} imported={imported} />} />
					<ValueImportDialog
						open={importing}
						onOpenChange={setImporting}
						rows={data.rows}
						currency={data.settings.currency}
						onImported={(count) => {
							estimate.reset();
							setImported(count);
							setVersion((v) => v + 1);
						}}
					/>
				</>
			)}
		</PageHeader>
	);
}
