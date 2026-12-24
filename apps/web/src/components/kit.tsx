import { IconAlertTriangle, type Icon as TablerIcon } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";
import { m } from "@/paraglide/messages";

/** The highlighter. Reserved for the tracked brand and its own figures. */
export function Marked({ children, className }: { children: ReactNode; className?: string }) {
	return <span className={cn("marked", className)}>{children}</span>;
}

/** A numbered source marker, as in `answer text [3]`. */
export function Ref({ n, className }: { n: number; className?: string }) {
	return <span className={cn("font-mono text-[0.6875rem] text-muted-foreground", className)}>[{n}]</span>;
}

export function Section({
	title,
	description,
	actions,
	children,
	className,
	flush,
}: {
	title?: ReactNode;
	description?: ReactNode;
	actions?: ReactNode;
	children: ReactNode;
	className?: string;
	/** For a table or list that runs edge to edge. */
	flush?: boolean;
}) {
	return (
		<section className={cn("min-w-0 overflow-hidden rounded-lg border bg-card", className)}>
			{(title || actions) && (
				<header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-3.5 pb-3">
					<div className="min-w-0">
						<h2 className="text-[0.9375rem] font-semibold">{title}</h2>
						{description && <p className="mt-0.5 text-sm text-pretty text-muted-foreground">{description}</p>}
					</div>
					{actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
				</header>
			)}
			<div className={flush ? undefined : cn("px-4 pb-4", !title && !actions && "pt-4")}>{children}</div>
		</section>
	);
}

export type Tone = "neutral" | "brand" | "positive" | "caution" | "negative";

const TONES: Record<Tone, string> = {
	neutral: "bg-muted text-muted-foreground",
	brand: "bg-marker text-marker-foreground",
	positive: "bg-positive-soft text-positive",
	caution: "bg-caution-soft text-caution",
	negative: "bg-negative-soft text-negative",
};

export function Pill({
	tone = "neutral",
	children,
	className,
}: {
	tone?: Tone;
	children: ReactNode;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap",
				TONES[tone],
				className,
			)}
		>
			{children}
		</span>
	);
}

export interface Figure {
	label: string;
	value: ReactNode;
	note?: ReactNode;
	/** Marks the brand's own headline number. */
	marked?: boolean;
}

/** Figures in one ruled row, rather than a card each. */
export function FigureRow({ figures, loading }: { figures: Figure[]; loading?: boolean }) {
	return (
		<dl className="grid grid-cols-2 overflow-hidden rounded-lg border bg-border gap-px sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none">
			{figures.map((figure) => (
				<div key={figure.label} className="min-w-0 bg-card px-4 py-3 max-sm:last:odd:col-span-2">
					<dt className="text-sm text-muted-foreground">{figure.label}</dt>
					<dd className="mt-1">
						{loading ? (
							<Skeleton className="h-8 w-20" />
						) : (
							<span className="text-2xl font-semibold tracking-tight">
								{figure.marked ? <Marked>{figure.value}</Marked> : figure.value}
							</span>
						)}
						{figure.note && !loading && (
							<span className="mt-0.5 block text-xs text-muted-foreground">{figure.note}</span>
						)}
					</dd>
				</div>
			))}
		</dl>
	);
}

export function EmptyState({
	icon: Icon,
	title,
	children,
	action,
}: {
	icon?: TablerIcon;
	title: ReactNode;
	children?: ReactNode;
	action?: ReactNode;
}) {
	return (
		<div className="flex flex-col items-start gap-3 rounded-lg border border-dashed px-6 py-8 sm:flex-row sm:items-center">
			{Icon && <Icon className="size-7 shrink-0 text-muted-foreground" stroke={1.5} />}
			<div className="min-w-0 flex-1">
				<h2 className="font-semibold">{title}</h2>
				{children && <div className="mt-1 max-w-[62ch] text-sm text-pretty text-muted-foreground">{children}</div>}
			</div>
			{action && <div className="shrink-0">{action}</div>}
		</div>
	);
}

export function LoadFailed({ onRetry }: { onRetry?: () => void }) {
	return (
		<EmptyState
			icon={IconAlertTriangle}
			title={m.couldnt_load_this()}
			action={
				onRetry && (
					<Button variant="outline" onClick={onRetry}>
						{m.try_again()}
					</Button>
				)
			}
		>
			{m.couldnt_load_this_detail()}
		</EmptyState>
	);
}

/** A share of 1 as a thin bar; the brand's own is drawn in marker. */
export function Meter({ value, marked, className }: { value: number; marked?: boolean; className?: string }) {
	const width = `${Math.max(0, Math.min(1, value)) * 100}%`;
	return (
		<span className={cn("block h-1.5 overflow-hidden rounded-full bg-muted", className)} aria-hidden="true">
			<span
				className={cn(
					"block h-full rounded-full",
					marked ? "bg-marker ring-1 ring-inset ring-foreground/15" : "bg-primary/55",
				)}
				style={{ width }}
			/>
		</span>
	);
}
