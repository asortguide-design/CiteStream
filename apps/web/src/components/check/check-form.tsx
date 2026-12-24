import { useNavigate } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { type FormEvent, type ReactNode, useState } from "react";
import { CaptchaError, captchaFailedMessage, useTurnstile } from "@/hooks/use-turnstile";
import { m } from "@/paraglide/messages";
import { startBrandCheckFn } from "@/server/brand-check";

export type CheckProblem = NonNullable<Awaited<ReturnType<typeof startBrandCheckFn>>["problem"]>;

// Message functions, not strings, so the text is looked up when it is shown.
const PROBLEMS: Record<CheckProblem, () => string> = {
	website: m.check_problem_website,
	city: m.check_problem_city,
	rival: m.check_problem_rival,
	rival_is_you: m.check_problem_rival_is_you,
	visitor_limit: m.check_visitor_limit,
	site_limit: m.check_site_limit,
	could_not_start: m.check_could_not_start,
	bot: captchaFailedMessage,
};

const FIELD_OF: Partial<Record<CheckProblem, string>> = {
	website: "check-website",
	city: "check-city",
	rival: "check-rival",
	rival_is_you: "check-rival",
};

export interface CheckError {
	/** The field it belongs under, or none when it is about the whole form. */
	field?: string;
	text: string;
}

export const checkError = (problem: CheckProblem = "could_not_start"): CheckError => ({
	field: FIELD_OF[problem],
	text: PROBLEMS[problem](),
});

export function Field({
	id,
	label,
	optional,
	hint,
	error,
	children,
}: {
	id: string;
	label: string;
	optional?: boolean;
	hint?: string;
	error?: string;
	children: ReactNode;
}) {
	return (
		<div className="space-y-1.5">
			<Label htmlFor={id}>
				{label}
				{optional && <span className="font-normal text-muted-foreground">{m.check_optional()}</span>}
			</Label>
			{children}
			{(error || hint) && (
				<p
					id={`${id}-note`}
					className={error ? "text-sm text-destructive" : "text-sm text-pretty text-muted-foreground"}
				>
					{error ?? hint}
				</p>
			)}
		</div>
	);
}

/** Website, city and rival, named as `startBrandCheckFn` and `createPitchFn` expect them. */
export function CheckFields({ error, websiteLabel }: { error: CheckError | null; websiteLabel: string }) {
	const errorFor = (id: string) => (error?.field === id ? error.text : undefined);
	return (
		<>
			<Field id="check-website" label={websiteLabel} error={errorFor("check-website")}>
				<Input
					id="check-website"
					name="website"
					required
					maxLength={300}
					inputMode="url"
					autoCapitalize="none"
					autoCorrect="off"
					placeholder="yourshop.com"
					aria-invalid={Boolean(errorFor("check-website"))}
					aria-describedby={errorFor("check-website") ? "check-website-note" : undefined}
				/>
			</Field>
			<Field id="check-city" label={m.check_city()} optional hint={m.check_city_hint()} error={errorFor("check-city")}>
				<Input
					id="check-city"
					name="city"
					maxLength={100}
					aria-invalid={Boolean(errorFor("check-city"))}
					aria-describedby="check-city-note"
				/>
			</Field>
			<Field
				id="check-rival"
				label={m.check_rival()}
				optional
				hint={m.check_rival_hint()}
				error={errorFor("check-rival")}
			>
				<Input
					id="check-rival"
					name="rival"
					maxLength={300}
					autoCorrect="off"
					aria-invalid={Boolean(errorFor("check-rival"))}
					aria-describedby="check-rival-note"
				/>
			</Field>
		</>
	);
}

export function CheckForm() {
	const navigate = useNavigate();
	const turnstile = useTurnstile();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<CheckError | null>(null);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const value = (name: string) => String(form.get(name) ?? "");
		setBusy(true);
		setError(null);
		try {
			const captcha = (await turnstile.getCaptchaHeaders())?.["x-captcha-response"];
			const started = await startBrandCheckFn({
				data: { website: value("website"), city: value("city"), rival: value("rival"), captcha },
			});
			if (started.token) {
				await navigate({ to: "/check/$token", params: { token: started.token } });
				return;
			}
			setError(checkError(started.problem));
		} catch (problem) {
			setError({ text: problem instanceof CaptchaError ? problem.message : m.check_could_not_start() });
		}
		setBusy(false);
	}

	return (
		<form onSubmit={submit} className="space-y-5 rounded-lg border bg-card p-6 sm:p-7">
			<CheckFields error={error} websiteLabel={m.check_website()} />
			{turnstile.widget}
			{error && !error.field && (
				<p role="alert" className="text-sm text-destructive">
					{error.text}
				</p>
			)}
			<Button type="submit" size="lg" className="w-full" disabled={busy}>
				{busy ? m.check_starting() : m.check_run()}
			</Button>
			<p className="text-xs text-pretty text-muted-foreground">{m.check_is_public()}</p>
		</form>
	);
}
