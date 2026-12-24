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
import { Label } from "@workspace/ui/components/label";
import { Spinner } from "@workspace/ui/components/spinner";
import { useState } from "react";
import { emailIn, GoogleKeyField, linkTo } from "@/components/google-key-field";
import { RichMessage } from "@/components/rich-message";
import { WriteErrorMessage } from "@/components/write-error-message";
import { useTrafficWrites } from "@/hooks/use-traffic";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";

const API_PAGE = "https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com";
const ACCOUNTS_PAGE = "https://console.cloud.google.com/iam-admin/serviceaccounts";
const ANALYTICS = "https://analytics.google.com/analytics/web/";

function Steps({ email }: { email: string | null }) {
	return (
		<ol className="list-decimal space-y-2 pl-5 text-sm text-pretty marker:text-muted-foreground">
			<li>
				<RichMessage message={m.ga_step_api} tags={{ link: linkTo(API_PAGE) }} />
			</li>
			<li>
				<RichMessage message={m.ga_step_account} tags={{ link: linkTo(ACCOUNTS_PAGE) }} />
			</li>
			<li>{m.ga_step_key()}</li>
			<li>
				<RichMessage message={m.ga_step_access} tags={{ link: linkTo(ANALYTICS) }} />
				{email && <code className="mt-1 block text-xs break-all">{email}</code>}
			</li>
			<li>{m.ga_step_property()}</li>
		</ol>
	);
}

export function TrafficConnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const [propertyId, setPropertyId] = useState("");
	const [keyFile, setKeyFile] = useState("");
	const { connect } = useTrafficWrites();
	const writeError = useWriteErrorMessage();

	const close = (next: boolean) => {
		if (connect.isPending) return;
		if (!next) {
			setKeyFile("");
			connect.reset();
		}
		onOpenChange(next);
	};

	return (
		<Dialog open={open} onOpenChange={close}>
			<DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{m.connect_google_analytics()}</DialogTitle>
					<DialogDescription>{m.connect_google_analytics_detail()}</DialogDescription>
				</DialogHeader>
				<Steps email={emailIn(keyFile)} />
				<form
					className="space-y-4 border-t pt-4"
					onSubmit={(e) => {
						e.preventDefault();
						connect.mutate(
							{ propertyId, keyFile },
							{
								onSuccess: () => {
									setKeyFile("");
									connect.reset();
									onOpenChange(false);
								},
							},
						);
					}}
				>
					<div className="space-y-2">
						<Label htmlFor="ga-property">{m.property_id()}</Label>
						<Input
							id="ga-property"
							required
							inputMode="numeric"
							placeholder="123456789"
							autoComplete="off"
							value={propertyId}
							onChange={(e) => setPropertyId(e.target.value)}
						/>
					</div>
					<GoogleKeyField value={keyFile} onChange={setKeyFile} />
					{connect.isError && (
						<p role="alert" className="rounded-md bg-negative-soft px-3 py-2 text-sm text-negative break-words">
							<WriteErrorMessage message={writeError(connect.error, m.that_didnt_work())} />
						</p>
					)}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => close(false)} disabled={connect.isPending}>
							{m.cancel()}
						</Button>
						<Button type="submit" disabled={connect.isPending || !propertyId.trim() || !keyFile.trim()}>
							{connect.isPending && <Spinner />}
							{connect.isPending ? m.checking_connection() : m.connect()}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
