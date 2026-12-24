import { Label } from "@workspace/ui/components/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useId } from "react";

export function Field({
	label,
	help,
	className,
	children,
}: {
	label: string;
	help?: string;
	className?: string;
	children: (id: string) => ReactNode;
}) {
	const id = useId();
	return (
		<div className={cn("min-w-0 space-y-1.5", className)}>
			<Label htmlFor={id}>{label}</Label>
			{children(id)}
			{help && <p className="text-xs text-pretty text-muted-foreground">{help}</p>}
		</div>
	);
}

export interface Option<T extends string> {
	value: T;
	label: string;
}

export function SelectField<T extends string>({
	label,
	value,
	options,
	onChange,
	className,
}: {
	label: string;
	value: T;
	options: Option<T>[];
	onChange: (value: T) => void;
	className?: string;
}) {
	return (
		<Field label={label} className={className}>
			{(id) => (
				<Select items={options} value={value} onValueChange={(next) => next !== null && onChange(next as T)}>
					<SelectTrigger id={id} className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{options.map((option) => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			)}
		</Field>
	);
}
