import { labelForModelFilter } from "@workspace/config/model-filter";
import { getModelMeta } from "@workspace/config/models";
import { ModelIcon } from "@workspace/ui/brand/model-icon";
import type { TrackedTarget } from "@/lib/model-filter";
import { m } from "@/paraglide/messages";

/** Self-hosted deployments choose assistants on the server, so this confirms them rather than offering a choice. */
export function AssistantsStep({ targets, noWorker }: { targets: TrackedTarget[]; noWorker: boolean }) {
	return (
		<div className="space-y-4">
			{targets.length > 0 ? (
				<ul className="divide-y rounded-lg border">
					{targets.map((target) => (
						<li key={target.value} className="flex items-center gap-3 px-4 py-3 text-sm">
							<ModelIcon iconId={getModelMeta(target.model).iconId} className="size-4 shrink-0" />
							<span className="font-medium">{labelForModelFilter(target.value)}</span>
						</li>
					))}
				</ul>
			) : (
				<p className="rounded-md bg-caution-soft px-4 py-3 text-sm text-pretty">{m.no_assistants_set_up()}</p>
			)}
			<p className="text-sm text-pretty text-muted-foreground">{m.assistants_are_set_on_server()}</p>
			{noWorker && (
				<p className="rounded-md bg-caution-soft px-4 py-3 text-sm text-pretty">{m.answers_need_worker()}</p>
			)}
		</div>
	);
}
