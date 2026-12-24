import { IconMapPin } from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Spinner } from "@workspace/ui/components/spinner";
import { Textarea } from "@workspace/ui/components/textarea";
import { useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { Field } from "@/components/act/field";
import { PromptPicker, usePromptNames } from "@/components/act/prompt-picker";
import { formatMonthlyUsd } from "@/components/country-picker";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { cityVariants, MAX_CITIES, nameCity, readCities } from "@/lib/city-variants";
import { countryName } from "@/lib/market-names";
import { promptCost } from "@/lib/market-support";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { trackCitiesFn } from "@/server/cities";
import { getMarketSupportFn } from "@/server/market-support";

function CitiesDialog({ onClose }: { onClose: () => void }) {
	const brandId = useBrandId();
	const queryClient = useQueryClient();
	const { data: brand } = useBrand(brandId);
	const { data: support } = useQuery({
		queryKey: ["market-support", brandId],
		queryFn: () => getMarketSupportFn({ data: { brandId } }),
	});
	const names = usePromptNames();
	const [promptIds, setPromptIds] = useState<string[]>([]);
	const [text, setText] = useState("");
	const [inWording, setInWording] = useState(true);
	const errorMessage = useWriteErrorMessage();

	const cities = readCities(text);
	const sources = promptIds.map((id) => ({ id, value: names?.get(id) ?? "" }));
	const count = cityVariants(sources, cities, inWording).length;
	const each = support ? promptCost(support).monthlyUsd : null;
	const tooMany = cities.length > MAX_CITIES;
	const example = sources[0]?.value ?? m.example_local_question();

	const track = useMutation({
		mutationFn: () => trackCitiesFn({ data: { brandId, promptIds, cities, inWording } }),
		onSuccess: ({ added }) => {
			if (added === 0) return;
			queryClient.invalidateQueries();
			onClose();
		},
	});

	return (
		<Dialog open onOpenChange={(open) => !open && !track.isPending && onClose()}>
			<DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{m.ask_in_cities()}</DialogTitle>
					<DialogDescription>{m.ask_in_cities_detail()}</DialogDescription>
				</DialogHeader>
				<PromptPicker label={m.questions()} selected={promptIds} onChange={setPromptIds} withCities={false} />
				<Field
					label={m.cities()}
					help={m.cities_help({ country: countryName(brand?.country ?? "US"), max: MAX_CITIES })}
				>
					{(id) => (
						<Textarea
							id={id}
							rows={4}
							placeholder={m.cities_placeholder()}
							value={text}
							onChange={(event) => setText(event.target.value)}
						/>
					)}
				</Field>
				<label htmlFor="city-in-wording" className="flex cursor-pointer items-start gap-2.5 text-sm">
					<Checkbox
						id="city-in-wording"
						className="mt-0.5"
						checked={inWording}
						onCheckedChange={(checked) => setInWording(checked)}
					/>
					<span className="min-w-0 text-pretty">
						<span className="font-medium">{m.city_in_wording()}</span>
						<span className="block text-muted-foreground">
							{m.city_in_wording_help({ before: example, after: nameCity(example, cities[0] ?? "Jaipur") })}
						</span>
					</span>
				</label>
				<p role="status" className="text-sm empty:hidden">
					{track.data?.added === 0
						? m.cities_already_asked()
						: tooMany
							? m.too_many_cities({ max: MAX_CITIES })
							: count > 0 && (
									<>
										{m.count_new_questions({ count })}{" "}
										{each !== null && m.cities_cost({ amount: formatMonthlyUsd(each * count) })}
									</>
								)}
				</p>
				<FormError message={track.error && errorMessage(track.error, m.that_didnt_work())} />
				<DialogFooter>
					<Button variant="outline" onClick={onClose} disabled={track.isPending}>
						{m.cancel()}
					</Button>
					<Button onClick={() => track.mutate()} disabled={track.isPending || count === 0 || tooMany}>
						{track.isPending && <Spinner className="size-3.5" />}
						{m.add_count_questions({ count: Math.max(count, 1) })}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

export function AskInCities() {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button onClick={() => setOpen(true)}>
				<IconMapPin />
				{m.ask_in_cities()}
			</Button>
			{open && <CitiesDialog onClose={() => setOpen(false)} />}
		</>
	);
}
