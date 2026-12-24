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
import { CopyField } from "@/components/copy-button";
import { emailIn, GoogleKeyField, linkTo } from "@/components/google-key-field";
import { RichMessage } from "@/components/rich-message";
import { Segmented } from "@/components/segmented";
import { useSourceWrites } from "@/hooks/use-search-data";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { ProofMethod, SiteProofs } from "@/server/search-console";

const API_PAGE = "https://console.cloud.google.com/apis/library/searchconsole.googleapis.com";
const ACCOUNTS_PAGE = "https://console.cloud.google.com/iam-admin/serviceaccounts";
const USERS_PAGE = "https://search.google.com/search-console/users";
const VERIFY_API_PAGE = "https://console.cloud.google.com/apis/library/siteverification.googleapis.com";

function Steps() {
	return (
		<ol className="list-decimal space-y-2 pl-5 text-sm text-pretty marker:text-muted-foreground">
			<li>
				<RichMessage message={m.sc_step_api} tags={{ link: linkTo(API_PAGE) }} />
			</li>
			<li>
				<RichMessage message={m.sc_step_verify_api} tags={{ link: linkTo(VERIFY_API_PAGE) }} />
			</li>
			<li>
				<RichMessage message={m.ga_step_account} tags={{ link: linkTo(ACCOUNTS_PAGE) }} />
			</li>
			<li>{m.ga_step_key()}</li>
		</ol>
	);
}

function RecordProof({ proofs: { domain, record } }: { proofs: SiteProofs }) {
	return (
		<>
			<p>{m.proof_record_where({ domain })}</p>
			<dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2">
				<dt className="text-muted-foreground">{m.proof_record_type()}</dt>
				<dd className="font-mono">TXT</dd>
				<dt className="text-muted-foreground">{m.proof_record_name()}</dt>
				<dd>
					<span className="font-mono">@</span>{" "}
					<span className="text-xs text-muted-foreground">{m.proof_record_name_note({ domain })}</span>
				</dd>
				<dt className="text-muted-foreground">{m.proof_record_value()}</dt>
				<dd>
					<CopyField value={record} label={m.proof_record_value()} />
				</dd>
			</dl>
			<p className="text-muted-foreground">{m.proof_record_wait()}</p>
		</>
	);
}

function TagProof({ proofs: { homepage, tag } }: { proofs: SiteProofs }) {
	return (
		<>
			<p>{m.proof_tag_where({ homepage })}</p>
			<CopyField value={tag} label={m.proof_homepage_tag()} />
			<p className="text-muted-foreground">{m.proof_tag_scope({ homepage })}</p>
		</>
	);
}

function Proofs({
	proofs,
	email,
	method,
	onMethod,
}: {
	proofs: SiteProofs;
	email: string;
	method: ProofMethod;
	onMethod: (method: ProofMethod) => void;
}) {
	return (
		<div className="space-y-3 text-sm text-pretty">
			<Segmented<ProofMethod>
				label={m.proof_place()}
				value={method}
				onChange={onMethod}
				segments={[
					{ value: "DNS_TXT", label: m.proof_domain_record() },
					{ value: "META", label: m.proof_homepage_tag() },
				]}
			/>
			{method === "DNS_TXT" ? <RecordProof proofs={proofs} /> : <TagProof proofs={proofs} />}
			<ul className="list-disc space-y-1 border-t pt-3 pl-4 text-muted-foreground">
				<li className="wrap-anywhere">
					<RichMessage message={m.proof_or_add_user} inputs={{ email }} tags={{ link: linkTo(USERS_PAGE) }} />
				</li>
				<li>{m.proof_come_back()}</li>
				<li>{m.proof_keep()}</li>
				<li>{m.proof_owner_note()}</li>
			</ul>
		</div>
	);
}

export function ConsoleConnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const [keyFile, setKeyFile] = useState("");
	const [proofs, setProofs] = useState<SiteProofs | null>(null);
	const [method, setMethod] = useState<ProofMethod>("DNS_TXT");
	const { connect } = useSourceWrites();
	const errorMessage = useWriteErrorMessage();

	const finish = () => {
		setKeyFile("");
		setProofs(null);
		connect.reset();
		onOpenChange(false);
	};

	return (
		<Dialog open={open} onOpenChange={(next) => !next && !connect.isPending && finish()}>
			<DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{proofs ? m.prove_site() : m.connect_search_console()}</DialogTitle>
					<DialogDescription>{proofs ? m.prove_site_detail() : m.connect_search_console_detail()}</DialogDescription>
				</DialogHeader>
				{!proofs && <Steps />}
				<form
					className="space-y-4 border-t pt-4"
					onSubmit={(e) => {
						e.preventDefault();
						connect.mutate(
							{ keyFile, method: proofs ? method : undefined },
							{ onSuccess: (result) => (result.connected ? finish() : setProofs(result.proofs)) },
						);
					}}
				>
					{proofs ? (
						<Proofs proofs={proofs} email={emailIn(keyFile) ?? ""} method={method} onMethod={setMethod} />
					) : (
						<GoogleKeyField value={keyFile} onChange={setKeyFile} />
					)}
					<FormError message={connect.error && errorMessage(connect.error, m.that_didnt_work())} />
					<DialogFooter>
						<Button type="button" variant="outline" onClick={finish} disabled={connect.isPending}>
							{proofs ? m.close() : m.cancel()}
						</Button>
						<Button type="submit" disabled={connect.isPending || !keyFile.trim()}>
							{connect.isPending && <Spinner />}
							{connect.isPending ? m.checking_connection() : proofs ? m.check_and_connect() : m.connect()}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
