import type { FanoutSupport } from "@workspace/config/fanout-support";
import { getModelMeta } from "@workspace/config/models";
import { ModelIcon } from "@workspace/ui/brand/model-icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { InfoTitle } from "@/components/info-tip";
import { Pill, Section, type Tone } from "@/components/kit";
import type { TrackedTarget } from "@/lib/model-filter";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

type Status = FanoutSupport["status"];

const RANK: Record<Status, number> = { supported: 0, discontinued: 1, unknown: 2, never: 3 };

const TONES: Record<Status, Tone> = {
	supported: "positive",
	discontinued: "caution",
	unknown: "neutral",
	never: "neutral",
};

const formatDay = (day: string, year = true) =>
	new Date(`${day}T00:00:00Z`).toLocaleDateString(getLocale(), {
		month: "short",
		day: "numeric",
		...(year ? { year: "numeric" } : {}),
		timeZone: "UTC",
	});

function label(support: FanoutSupport): string {
	switch (support.status) {
		case "supported":
			return m.available();
		case "discontinued":
			return m.stopped_since({ since: formatDay(support.since, false) });
		case "never":
			return m.not_exposed();
		case "unknown":
			return m.unknown();
	}
}

function detail(name: string, support: FanoutSupport): string {
	switch (support.status) {
		case "supported":
			return m.name_reveals_web_searches({ name });
		case "discontinued":
			return m.name_stopped_revealing_its({ name, since: formatDay(support.since) });
		case "never":
			return m.name_doesnt_reveal_web({ name });
		case "unknown":
			return m.we_havent_confirmed_whether({ name });
	}
}

export function fanoutByModel(targets: TrackedTarget[]): { model: string; support: FanoutSupport }[] {
	const best = new Map<string, FanoutSupport>();
	for (const { model, fanout } of targets) {
		if (!fanout) continue;
		const current = best.get(model);
		if (!current || RANK[fanout.status] < RANK[current.status]) best.set(model, fanout);
	}
	return [...best].map(([model, support]) => ({ model, support }));
}

export function FanoutEngineStatusCard({ targets, model }: { targets: TrackedTarget[]; model?: string }) {
	const engines = fanoutByModel(targets).filter((e) => !model || e.model === model);
	if (engines.length === 0) return null;
	return (
		<Section title={<InfoTitle title={m.query_availability()}>{m.not_every_engine_reveals()}</InfoTitle>}>
			<ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
				{engines.map(({ model, support }) => {
					const meta = getModelMeta(model);
					return (
						<li key={model}>
							<Tooltip>
								<TooltipTrigger className="inline-flex cursor-help items-center gap-1.5 rounded-sm focus-visible:outline-2 focus-visible:outline-ring">
									<ModelIcon iconId={meta.iconId} className="size-4" />
									<span className="font-medium">{meta.label}</span>
									<Pill tone={TONES[support.status]}>{label(support)}</Pill>
								</TooltipTrigger>
								<TooltipContent className="max-w-xs text-sm font-normal">{detail(meta.label, support)}</TooltipContent>
							</Tooltip>
						</li>
					);
				})}
			</ul>
		</Section>
	);
}
