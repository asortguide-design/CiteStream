import { Button } from "@workspace/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Spinner } from "@workspace/ui/components/spinner";
import { useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { emailIn, GoogleKeyField, linkTo } from "@/components/google-key-field";
import { RichMessage } from "@/components/rich-message";
import { useSourceWrites } from "@/hooks/use-search-data";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";

const API_PAGE = "https://console.cloud.google.com/apis/library/searchconsole.googleapis.com";
const ACCOUNTS_PAGE = "https://console.cloud.google.com/iam-admin/serviceaccounts";
const SEARCH_CONSOLE = "https://search.google.com/search-console";

function Steps({ email }: { email: string | null }) {
	return (
		<ol className="list-decimal space-y-2 pl-5 text-sm text-pretty marker:text-muted-foreground">
			<li>
				<RichMessage message={m.sc_step_api} tags={{ link: linkTo(API_PAGE) }} />
			</li>
			<li>
				<RichMessage message={m.ga_step_account} tags={{ link: linkTo(ACCOUNTS_PAGE) }} />
			</li>
			<li>{m.ga_step_key()}</li>
			<li>
				<RichMessage message={m.sc_step_access} tags={{ link: linkTo(SEARCH_CONSOLE) }} />
				{email && <code className="mt-1 block text-xs break-all">{email}</code>}
			</li>
		</ol>
	);
}

export function ConsoleConnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const [keyFile, setKeyFile] = useState("");
	const { connect } = useSourceWrites();
	const errorMessage = useWriteErrorMessage();

	const finish = () => {
		setKeyFile("");
		connect.reset();
		onOpenChange(false);
	};

	return (
		<Dialog open={open} onOpenChange={(next) => !next && !connect.isPending && finish()}>
			<DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{m.connect_search_console()}</DialogTitle>
					<DialogDescription>{m.connect_search_console_detail()}</DialogDescription>
				</DialogHeader>
				<Steps email={emailIn(keyFile)} />
				<form
					className="space-y-4 border-t pt-4"
					onSubmit={(e) => {
						e.preventDefault();
						connect.mutate(keyFile, { onSuccess: finish });
					}}
				>
					<GoogleKeyField value={keyFile} onChange={setKeyFile} />
					<FormError message={connect.error && errorMessage(connect.error, m.that_didnt_work())} />
					<DialogFooter>
						<Button type="button" variant="outline" onClick={finish} disabled={connect.isPending}>
							{m.cancel()}
						</Button>
						<Button type="submit" disabled={connect.isPending || !keyFile.trim()}>
							{connect.isPending && <Spinner />}
							{connect.isPending ? m.checking_connection() : m.connect()}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
