import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import type { ReactNode } from "react";
import type { Option } from "@/components/act/field";
import { FilterTriggerButton } from "@/components/filter-bar";

/** A filter beside a page title; the first option is "no filter". */
export function FilterMenu({
	icon,
	options,
	value,
	onChange,
}: {
	icon: ReactNode;
	options: Option<string>[];
	value: string | undefined;
	onChange: (value: string | undefined) => void;
}) {
	const [unfiltered] = options;
	const selected = options.find((option) => option.value === value) ?? unfiltered;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={<FilterTriggerButton icon={icon} label={selected.label} active={selected !== unfiltered} />}
			/>
			<DropdownMenuContent align="start" className="w-56">
				<DropdownMenuRadioGroup
					value={selected.value}
					onValueChange={(next) => onChange(next === unfiltered.value ? undefined : String(next))}
				>
					{options.map((option) => (
						<DropdownMenuRadioItem key={option.value} value={option.value}>
							{option.label}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
