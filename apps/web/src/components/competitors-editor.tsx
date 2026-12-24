/**
 * Shared competitor list editor — used by both the settings/competitors page
 * (long-lived edits) and the prompt wizard's Review step (one-shot setup).
 *
 * Controlled component: caller owns the `competitors` array + the change
 * callbacks. State helpers like expand/collapse and the "X/MAX competitors
 * configured" footer live here so both surfaces look identical.
 */

import { IconInfoCircle, IconPencil, IconTrash } from "@tabler/icons-react";
import { cleanAndValidateDomain } from "@workspace/lib/citations/domain-categories";
import { MAX_COMPETITORS } from "@workspace/lib/constants";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { TagsInput } from "@workspace/ui/components/tags-input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { Plus } from "lucide-react";
import { useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import { Marked, Meter } from "@/components/kit";
import { RichMessage } from "@/components/rich-message";
import { SiteIcon } from "@/components/site-icon";
import { formatShare } from "@/components/trust/format";
import { m } from "@/paraglide/messages";

export interface CompetitorEntry {
	_key: string;
	name: string;
	domains: string[];
	aliases: string[];
	expanded: boolean;
}

interface CompetitorsEditorProps {
	competitors: CompetitorEntry[];
	onChange: (next: CompetitorEntry[]) => void;
	disabled?: boolean;
	/** Share of recent answers naming each saved competitor; adds the column that shows it. */
	visibilityOf?: (name: string) => number | null;
	/** The tracked brand, shown above its rivals to compare with. */
	brand?: { name: string; website: string; visibility: number | null };
}

function Visibility({ share, marked }: { share: number | null; marked?: boolean }) {
	return (
		<div className="flex w-28 shrink-0 items-center gap-2 max-sm:w-14">
			{share === null ? (
				<span className="text-xs text-muted-foreground">{m.not_enough_data()}</span>
			) : (
				<>
					<Meter value={share} marked={marked} className="flex-1 max-sm:hidden" />
					<span className="w-10 text-right text-sm tabular-nums">{formatShare(share)}</span>
				</>
			)}
		</div>
	);
}

export function newCompetitorEntry(partial?: Partial<CompetitorEntry>): CompetitorEntry {
	return {
		_key: uuidv4(),
		name: partial?.name ?? "",
		domains: partial?.domains ?? [],
		aliases: partial?.aliases ?? [],
		expanded: partial?.expanded ?? true,
	};
}

export function CompetitorsEditor({ competitors, onChange, disabled, visibilityOf, brand }: CompetitorsEditorProps) {
	const validateDomain = useCallback((val: string): true | string => {
		const cleaned = cleanAndValidateDomain(val);
		if (!cleaned) return `"${val}" is not a valid domain`;
		return true;
	}, []);

	const update = (key: string, patch: Partial<CompetitorEntry>) => {
		onChange(competitors.map((c) => (c._key === key ? { ...c, ...patch } : c)));
	};
	const remove = (index: number) => onChange(competitors.filter((_, i) => i !== index));
	const add = () => {
		if (competitors.length >= MAX_COMPETITORS) return;
		onChange([...competitors, newCompetitorEntry()]);
	};

	const validCount = competitors.filter((c) => c.name.trim() && c.domains.some((d) => d.trim())).length;

	return (
		<div className="space-y-4">
			<div className="divide-y rounded-lg border bg-card empty:hidden">
				{brand && (
					<div className="flex items-center gap-3 px-4 py-3.5">
						<SiteIcon domain={brand.website} size="md" />
						<span className="min-w-0 flex-1 truncate text-sm font-medium">
							<Marked>{brand.name}</Marked>
						</span>
						<Visibility share={brand.visibility} marked />
						<span className="w-16 shrink-0" />
					</div>
				)}
				{competitors.map((competitor, index) => {
					const domains = competitor.domains.filter(Boolean);
					const name = competitor.name || m.unnamed_competitor();
					return (
						<div key={competitor._key}>
							<div className="flex items-center gap-3 px-4 py-2.5">
								<SiteIcon domain={domains[0]} size="md" />
								<div className="min-w-0 flex-1">
									<span
										className={cn(
											"block truncate text-sm font-medium",
											!competitor.name && "font-normal text-muted-foreground",
										)}
									>
										{name}
									</span>
									<span className="block truncate text-xs text-muted-foreground">
										{[
											domains.join(", "),
											competitor.aliases.length > 0 && m.also_called({ names: competitor.aliases.join(", ") }),
										]
											.filter(Boolean)
											.join(" · ")}
									</span>
								</div>
								{visibilityOf && <Visibility share={visibilityOf(competitor.name)} />}
								<div className="flex shrink-0">
									<Button
										type="button"
										variant="ghost"
										size="icon"
										className="size-8"
										aria-expanded={competitor.expanded}
										aria-label={m.edit_competitor_named({ name })}
										onClick={() => update(competitor._key, { expanded: !competitor.expanded })}
										disabled={disabled}
									>
										<IconPencil className="size-4" />
									</Button>
									<Button
										type="button"
										variant="ghost"
										size="icon"
										className="size-8"
										aria-label={m.remove_competitor_named({ name })}
										onClick={() => remove(index)}
										disabled={disabled}
									>
										<IconTrash className="size-4" />
									</Button>
								</div>
							</div>

							{competitor.expanded && (
								<div className="space-y-3 border-t bg-muted/40 px-4 pb-4">
									<div className="space-y-1.5 pt-3">
										<Label className="text-xs font-medium flex items-center gap-1.5">
											{m.name()}
											<Tooltip>
												<TooltipTrigger
													render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />}
												/>
												<TooltipContent className="max-w-xs text-xs font-normal">
													<RichMessage
														message={m.the_primary_name_used}
														tags={{ future: (children) => <strong>{children}</strong> }}
													/>
												</TooltipContent>
											</Tooltip>
										</Label>
										<Input
											type="text"
											value={competitor.name}
											onChange={(e) => update(competitor._key, { name: e.target.value })}
											placeholder={m.competitor_name()}
											className="bg-background"
											disabled={disabled}
										/>
									</div>

									<div className="space-y-1.5">
										<Label className="text-xs font-medium flex items-center gap-1.5">
											{m.domains()}
											<Tooltip>
												<TooltipTrigger
													render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />}
												/>
												<TooltipContent className="max-w-xs text-xs font-normal">
													{m.all_domains_owned_by()}
												</TooltipContent>
											</Tooltip>
										</Label>
										<TagsInput
											value={competitor.domains.filter(Boolean)}
											onValueChange={(values) => update(competitor._key, { domains: values })}
											placeholder={m.add_domain()}
											maxItems={10}
											normalizeValue={(raw) => cleanAndValidateDomain(raw) ?? raw.trim()}
											pasteSplitter={/[\n,\t]+/}
											onValidate={validateDomain}
										/>
									</div>

									<div className="space-y-1.5">
										<Label className="text-xs font-medium flex items-center gap-1.5">
											{m.aliases()}
											<Tooltip>
												<TooltipTrigger
													render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />}
												/>
												<TooltipContent className="max-w-xs text-xs font-normal">
													<RichMessage
														message={m.alternative_names_for_this}
														tags={{ future: (children) => <strong>{children}</strong> }}
													/>
												</TooltipContent>
											</Tooltip>
										</Label>
										<TagsInput
											value={competitor.aliases}
											onValueChange={(values) => update(competitor._key, { aliases: values })}
											placeholder={m.add_alias()}
											maxItems={10}
										/>
									</div>
								</div>
							)}
						</div>
					);
				})}
			</div>

			{competitors.length < MAX_COMPETITORS && (
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={add}
					className="flex items-center gap-2 cursor-pointer"
					disabled={disabled}
				>
					<Plus className="h-4 w-4" /> {m.add_competitor()}
				</Button>
			)}

			{competitors.length >= MAX_COMPETITORS && (
				<p className="text-xs text-muted-foreground">{m.maximum_of_max_competitors({ max: MAX_COMPETITORS })}</p>
			)}

			<p className="text-xs text-muted-foreground">
				<RichMessage
					message={m.count_max_competitors_configured}
					inputs={{ count: validCount, max: MAX_COMPETITORS }}
					tags={{ count: (children) => <strong>{children}</strong> }}
				/>
			</p>
		</div>
	);
}
