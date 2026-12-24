import { Button } from "@workspace/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Spinner } from "@workspace/ui/components/spinner";
import { useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { Field, SelectField } from "@/components/act/field";
import { linkTo } from "@/components/google-key-field";
import { RichMessage } from "@/components/rich-message";
import { useWordpressWrites, type WordpressForm } from "@/hooks/use-autopilot";
import { wordpressProfileUrl, wordpressSiteUrl } from "@/lib/wordpress";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";

export function WordpressConnectDialog({ website, onClose }: { website: string; onClose: () => void }) {
	const [form, setForm] = useState<WordpressForm>({ url: website, username: "", password: "", postType: "posts" });
	const { connect } = useWordpressWrites();
	const errorMessage = useWriteErrorMessage();
	const site = wordpressSiteUrl(form.url);
	const edit = (change: Partial<WordpressForm>) => setForm((current) => ({ ...current, ...change }));

	return (
		<Dialog open onOpenChange={(open) => !open && !connect.isPending && onClose()}>
			<DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{m.connect_wordpress()}</DialogTitle>
					<DialogDescription>{m.wordpress_detail()}</DialogDescription>
				</DialogHeader>
				<form
					className="space-y-4"
					onSubmit={(event) => {
						event.preventDefault();
						connect.mutate(form, { onSuccess: onClose });
					}}
				>
					<Field label={m.wp_site_address()} help={m.wp_site_address_help()}>
						{(id) => (
							<Input
								id={id}
								required
								inputMode="url"
								autoComplete="off"
								maxLength={2000}
								placeholder="https://example.com"
								value={form.url}
								onChange={(event) => edit({ url: event.target.value })}
							/>
						)}
					</Field>
					<ol className="list-decimal space-y-1.5 pl-5 text-sm text-pretty marker:text-muted-foreground">
						<li>
							<RichMessage
								message={m.wp_step_open}
								tags={{ link: site ? linkTo(wordpressProfileUrl(site)) : (children) => <strong>{children}</strong> }}
							/>
						</li>
						<li>{m.wp_step_name()}</li>
						<li>{m.wp_step_copy()}</li>
					</ol>
					<div className="grid items-start gap-4 sm:grid-cols-2">
						<Field label={m.wp_username()} help={m.wp_username_help()}>
							{(id) => (
								<Input
									id={id}
									required
									autoComplete="off"
									maxLength={200}
									value={form.username}
									onChange={(event) => edit({ username: event.target.value })}
								/>
							)}
						</Field>
						<Field label={m.wp_password()} help={m.wp_password_help()}>
							{(id) => (
								<Input
									id={id}
									type="password"
									required
									autoComplete="new-password"
									maxLength={200}
									value={form.password}
									onChange={(event) => edit({ password: event.target.value })}
								/>
							)}
						</Field>
					</div>
					<SelectField
						label={m.wp_send_as()}
						className="sm:max-w-48"
						value={form.postType}
						options={[
							{ value: "posts", label: m.wp_as_posts() },
							{ value: "pages", label: m.wp_as_pages() },
						]}
						onChange={(postType) => edit({ postType })}
					/>
					<FormError message={connect.error && errorMessage(connect.error, m.that_didnt_work())} />
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose} disabled={connect.isPending}>
							{m.cancel()}
						</Button>
						<Button type="submit" disabled={connect.isPending}>
							{connect.isPending && <Spinner className="size-3.5" />}
							{connect.isPending ? m.wp_checking() : m.connect()}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
