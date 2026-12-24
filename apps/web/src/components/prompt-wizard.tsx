/**
 * Sets up a new brand after its website is known: research it (or fill it in
 * by hand), check each part, save once at the end.
 */

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { cleanAndValidateDomain, validateAdditionalDomain } from "@workspace/lib/citations/domain-categories";
import type { OnboardingSuggestion } from "@workspace/lib/onboarding";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Spinner } from "@workspace/ui/components/spinner";
import { TagsInput } from "@workspace/ui/components/tags-input";
import { type ReactNode, useState } from "react";
import { type CompetitorEntry, CompetitorsEditor, newCompetitorEntry } from "@/components/competitors-editor";
import { type EditablePrompt, newPromptEntry, PromptsListEditor } from "@/components/prompts-list-editor";
import { AssistantsStep } from "@/components/setup/assistants-step";
import { ResearchStep } from "@/components/setup/research-step";
import { type SetupStep, StepList, setupSteps } from "@/components/setup/step-list";
import { WriteErrorMessage } from "@/components/write-error-message";
import { useBrandResearch } from "@/hooks/use-brand-research";
import { brandKeys, useBrand } from "@/hooks/use-brands";
import { citationKeys } from "@/hooks/use-citations";
import { dashboardKeys } from "@/hooks/use-dashboard-summary";
import { useDeploymentMode } from "@/hooks/use-deployment-features";
import { promptsSummaryKeys } from "@/hooks/use-prompts-summary";
import { validateWebsiteUrl } from "@/lib/brand-website";
import { trackEvent } from "@/lib/posthog";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { updateOnboardedBrandFn } from "@/server/onboarding";

interface WizardData {
	brandName: string;
	website: string;
	additionalDomains: string[];
	aliases: string[];
	competitors: CompetitorEntry[];
	prompts: EditablePrompt[];
}

type Patch = (patch: Partial<WizardData>) => void;

const DOMAIN_PASTE_SPLITTER = /[\n,\t]+/;
const MAX_TAGS = 10;
const normalizeDomain = (raw: string) => cleanAndValidateDomain(raw) ?? raw.trim();

const hasDomain = (competitor: CompetitorEntry) => competitor.domains.some((domain) => domain.trim());
const startedPrompts = (prompts: EditablePrompt[]) => prompts.filter((p) => p.enabled && p.value.trim());

function fromSuggestion(suggestion: OnboardingSuggestion, brand: { name: string; website: string }): WizardData {
	const website = brand.website || suggestion.website || "";
	const additionalDomains: string[] = [];
	for (const domain of suggestion.additionalDomains) {
		if (validateAdditionalDomain(domain, [website, ...additionalDomains]) === true) additionalDomains.push(domain);
	}
	return {
		brandName: suggestion.brandName || brand.name,
		website,
		additionalDomains,
		aliases: suggestion.aliases,
		competitors: suggestion.competitors.map((c) =>
			newCompetitorEntry({ name: c.name, domains: c.domains, aliases: c.aliases, expanded: false }),
		),
		prompts: suggestion.suggestedPrompts.map((p) => newPromptEntry({ value: p.prompt, tags: p.tags, enabled: true })),
	};
}

function byHand(brand: { name: string; website: string }): WizardData {
	return {
		brandName: brand.name,
		website: brand.website,
		additionalDomains: [],
		aliases: [],
		competitors: [newCompetitorEntry()],
		prompts: [newPromptEntry(), newPromptEntry(), newPromptEntry()],
	};
}

function toPayload(brandId: string, data: WizardData) {
	return {
		brandId,
		brandName: data.brandName.trim(),
		website: data.website.trim(),
		additionalDomains: data.additionalDomains,
		aliases: data.aliases,
		competitors: data.competitors
			.filter((c) => c.name.trim() && hasDomain(c))
			.map((c) => ({ name: c.name.trim(), domains: c.domains.filter((d) => d.trim()), aliases: c.aliases })),
		prompts: startedPrompts(data.prompts).map((p) => ({ value: p.value.trim(), tags: p.tags, enabled: true })),
	};
}

/** Why the reader can't move on from a step yet, or null. */
function missingFrom(step: SetupStep, data: WizardData): string | null {
	if (step === "brand") {
		if (!data.brandName.trim()) return m.brand_needs_a_name();
		const website = validateWebsiteUrl(data.website);
		return website.isValid ? null : website.error;
	}
	if (step === "competitors") {
		const incomplete = data.competitors.find((c) => Boolean(c.name.trim()) !== hasDomain(c));
		return incomplete ? m.competitor_needs_both({ name: incomplete.name.trim() || m.unnamed_competitor() }) : null;
	}
	if (step === "questions" && startedPrompts(data.prompts).length === 0) return m.add_at_least_one_question();
	return null;
}

function Field({ id, label, help, children }: { id?: string; label: string; help?: string; children: ReactNode }) {
	return (
		<div className="grid gap-1.5">
			{id ? <Label htmlFor={id}>{label}</Label> : <p className="text-sm font-medium">{label}</p>}
			{children}
			{help && <p className="text-xs text-pretty text-muted-foreground">{help}</p>}
		</div>
	);
}

function BrandFields({ data, patch }: { data: WizardData; patch: Patch }) {
	return (
		<div className="space-y-5">
			<Field id="wizard-name" label={m.brand_name()}>
				<Input id="wizard-name" value={data.brandName} onChange={(e) => patch({ brandName: e.target.value })} />
			</Field>
			<Field id="wizard-website" label={m.website_url()}>
				<Input id="wizard-website" value={data.website} onChange={(e) => patch({ website: e.target.value })} />
			</Field>
			<Field label={m.aliases()} help={m.other_names_help()}>
				<TagsInput
					value={data.aliases}
					onValueChange={(aliases) => patch({ aliases })}
					placeholder={m.add_alias()}
					searchPlaceholder={m.add_alias()}
					maxItems={MAX_TAGS}
				/>
			</Field>
			<Field label={m.additional_domains()} help={m.other_domains_help()}>
				<TagsInput
					value={data.additionalDomains}
					onValueChange={(additionalDomains) => patch({ additionalDomains })}
					placeholder={m.add_domain()}
					searchPlaceholder={m.add_domain()}
					maxItems={MAX_TAGS}
					normalizeValue={normalizeDomain}
					pasteSplitter={DOMAIN_PASTE_SPLITTER}
					onValidate={(value, current) => validateAdditionalDomain(value, [data.website.trim(), ...current])}
				/>
			</Field>
		</div>
	);
}

/** The page changes under the reader, so each step takes them to its heading. */
const focusOnArrival = (heading: HTMLHeadingElement | null) => heading?.focus();

const TITLES: Partial<Record<SetupStep, { title: () => string; detail: (found: boolean) => string }>> = {
	brand: { title: m.your_brand, detail: (found) => (found ? m.check_what_we_found() : m.names_ai_might_use()) },
	competitors: { title: m.your_competitors, detail: () => m.your_competitors_detail() },
	questions: {
		title: m.questions_to_ask,
		detail: (found) => (found ? m.questions_to_ask_found() : m.questions_to_ask_by_hand()),
	},
	assistants: { title: m.assistants_well_ask, detail: () => m.assistants_well_ask_detail() },
};

function useFinishSetup(brandId: string, onComplete: () => void) {
	const queryClient = useQueryClient();
	const router = useRouter();
	const writeError = useWriteErrorMessage();
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const finish = async (data: WizardData) => {
		setError(null);
		setSaving(true);
		try {
			const payload = toPayload(brandId, data);
			await updateOnboardedBrandFn({ data: payload });
			trackEvent("wizard_completed", {
				prompts_created: payload.prompts.length,
				competitors_created: payload.competitors.length,
				skipped: false,
			});
			// Deployments without an onboardingRedirectUrlTemplate skip the full reload, so what was fetched before setup has to go.
			for (const queryKey of [brandKeys.all, dashboardKeys.all, citationKeys.all, promptsSummaryKeys.all]) {
				queryClient.invalidateQueries({ queryKey });
			}
			// The $brand route loader feeds the sidebar, which has to notice the brand is set up.
			await router.invalidate();
			onComplete();
		} catch (err) {
			setError(writeError(err, m.failed_to_save()));
		} finally {
			setSaving(false);
		}
	};
	return { finish, saving, error };
}

function StepBody({
	step,
	data,
	patch,
	disabled,
	assistants,
}: {
	step: SetupStep;
	data: WizardData;
	patch: Patch;
	disabled: boolean;
	assistants: ReactNode;
}) {
	switch (step) {
		case "brand":
			return <BrandFields data={data} patch={patch} />;
		case "competitors":
			return (
				<CompetitorsEditor
					competitors={data.competitors}
					onChange={(competitors) => patch({ competitors })}
					disabled={disabled}
				/>
			);
		case "questions":
			return (
				<PromptsListEditor prompts={data.prompts} onChange={(prompts) => patch({ prompts })} showSystemTags={false} />
			);
		default:
			return assistants;
	}
}

/** Every part of the setup, one step at a time. Nothing is saved until the last. */
function Review({
	steps,
	initial,
	found,
	assistants,
	brandId,
	onComplete,
}: {
	steps: SetupStep[];
	initial: WizardData;
	/** The details came from research rather than from the reader. */
	found: boolean;
	assistants: ReactNode;
	brandId: string;
	onComplete: () => void;
}) {
	const first = steps.indexOf("brand");
	const [data, setData] = useState(initial);
	const [at, setAt] = useState(first);
	const [furthest, setFurthest] = useState(first);
	const [problem, setProblem] = useState<string | null>(null);
	const { finish, saving, error } = useFinishSetup(brandId, onComplete);
	const step = steps[at];
	const last = at === steps.length - 1;

	const open = (index: number) => {
		const missing = index > at ? missingFrom(step, data) : null;
		setProblem(missing);
		if (missing) return;
		setAt(index);
		setFurthest((current) => Math.max(current, index));
	};
	const save = () => {
		const missing = missingFrom(step, data);
		setProblem(missing);
		if (!missing) void finish(data);
	};
	const patch: Patch = (changes) => {
		setProblem(null);
		setData((current) => ({ ...current, ...changes }));
	};

	return (
		<div className="space-y-6">
			<StepList
				steps={steps}
				current={step}
				canOpen={(target) => steps.indexOf(target) >= first && steps.indexOf(target) <= furthest}
				onOpen={(target) => open(steps.indexOf(target))}
			/>
			<div>
				<h2 key={step} ref={focusOnArrival} tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none">
					{TITLES[step]?.title()}
				</h2>
				<p className="mt-1 max-w-[62ch] text-sm text-pretty text-muted-foreground">{TITLES[step]?.detail(found)}</p>
			</div>
			<StepBody step={step} data={data} patch={patch} disabled={saving} assistants={assistants} />
			{(problem || error) && (
				<p role="alert" className="rounded-md bg-negative-soft px-4 py-3 text-sm text-negative">
					{problem ?? <WriteErrorMessage message={error ?? ""} />}
				</p>
			)}
			<div className="flex flex-wrap gap-2 border-t pt-5">
				{at > first && (
					<Button variant="outline" onClick={() => open(at - 1)} disabled={saving}>
						{m.back()}
					</Button>
				)}
				{last ? (
					<Button onClick={save} disabled={saving}>
						{saving && <Spinner />}
						{saving ? m.saving() : m.start_with_count_questions({ count: startedPrompts(data.prompts).length })}
					</Button>
				) : (
					<Button onClick={() => open(at + 1)}>{m.continue_action()}</Button>
				)}
			</div>
		</div>
	);
}

export default function PromptWizard({ onComplete }: { onComplete: () => void }) {
	const { data: brand } = useBrand();
	const mode = useDeploymentMode();
	const [start, setStart] = useState<{ data: WizardData; found: boolean; noWorker: boolean } | null>(null);
	const research = useBrandResearch(brand ?? undefined, (suggestion) => {
		if (!brand) return;
		setStart({ data: fromSuggestion(suggestion, brand), found: true, noWorker: false });
		trackEvent("onboarding_analyzed", {
			competitor_count: suggestion.competitors.length,
			prompt_count: suggestion.suggestedPrompts.length,
		});
	});
	const steps = setupSteps(mode === "cloud");

	if (!brand) return null;
	if (start) {
		return (
			<Review
				steps={steps}
				initial={start.data}
				found={start.found}
				assistants={<AssistantsStep targets={brand.trackedTargets ?? []} noWorker={start.noWorker} />}
				brandId={brand.id}
				onComplete={onComplete}
			/>
		);
	}
	return (
		<div className="space-y-6">
			<StepList steps={steps} current="brand" />
			<ResearchStep
				website={brand.website}
				research={research}
				onByHand={() => {
					setStart({ data: byHand(brand), found: false, noWorker: research.noWorker });
					if (research.running) research.cancel();
				}}
			/>
		</div>
	);
}
