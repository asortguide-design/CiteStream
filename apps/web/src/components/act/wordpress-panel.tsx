import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Spinner } from "@workspace/ui/components/spinner";
import { useState } from "react";
import { FormError } from "@/components/act/confirm-dialog";
import { WordpressConnectDialog } from "@/components/act/wordpress-connect-dialog";
import { Section } from "@/components/kit";
import { useWordpress } from "@/hooks/use-autopilot";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useCheckWordpress, useSendToWordpress } from "@/hooks/use-drafts";
import { wordpressEditUrl } from "@/lib/wordpress";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import type { Draft } from "@/server/content-core";

interface PanelProps {
	draft: Pick<Draft, "id" | "status" | "wordpressId">;
	gaps: number;
	/** Saves what's being typed, since the saved text is what's sent. False when it couldn't. */
	beforeSend: () => Promise<boolean>;
}

/** What can be done with a page that's already in WordPress. */
function ExistingCopy({
	editUrl,
	live,
	busy,
	checking,
	onCheck,
}: {
	editUrl: string;
	live: boolean;
	busy: boolean;
	checking: boolean;
	onCheck: () => void;
}) {
	return (
		<>
			<a href={editUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
				{m.open_in_wordpress()}
			</a>
			{!live && (
				<Button variant="ghost" disabled={busy} onClick={onCheck}>
					{checking && <Spinner className="size-3.5" />}
					{m.check_if_live()}
				</Button>
			)}
		</>
	);
}

function Connected({ draft, gaps, beforeSend, siteUrl }: PanelProps & { siteUrl: string }) {
	const send = useSendToWordpress(draft.id);
	const check = useCheckWordpress(draft.id);
	const errorMessage = useWriteErrorMessage();
	const { wordpressId } = draft;
	const live = draft.status === "published";
	const busy = send.isPending || check.isPending;
	const error = send.error ?? check.error;

	const onSend = async () => {
		check.reset();
		if (await beforeSend()) send.mutate();
	};
	const onCheck = () => {
		send.reset();
		check.mutate();
	};

	return (
		<div className="grid gap-3 text-sm">
			{wordpressId !== null && (
				<p className="text-pretty text-muted-foreground">{live ? m.wp_live() : m.wp_draft_waiting()}</p>
			)}
			{gaps > 0 && <p className="text-pretty">{m.wp_gaps_left({ count: gaps })}</p>}
			<Button variant={wordpressId === null ? "default" : "outline"} onClick={onSend} disabled={busy}>
				{send.isPending && <Spinner className="size-3.5" />}
				{wordpressId === null ? m.send_as_draft() : m.send_changes()}
			</Button>
			{wordpressId !== null && (
				<ExistingCopy
					editUrl={wordpressEditUrl(siteUrl, wordpressId)}
					live={live}
					busy={busy}
					checking={check.isPending}
					onCheck={onCheck}
				/>
			)}
			<p role="status" className="text-muted-foreground empty:hidden">
				{send.isSuccess && m.wp_sent()}
				{check.data?.live === false && m.wp_not_live_yet()}
			</p>
			<FormError message={error && errorMessage(error, m.wp_unknown())} />
		</div>
	);
}

function NotConnected({ canConnect }: { canConnect: boolean }) {
	const { data: brand } = useBrand(useBrandId());
	const [connecting, setConnecting] = useState(false);
	return (
		<div className="grid gap-3 text-sm">
			<p className="text-pretty text-muted-foreground">
				{canConnect ? m.wp_connect_to_send() : m.encryption_key_needed()}
			</p>
			<Button variant="outline" onClick={() => setConnecting(true)} disabled={!canConnect}>
				{m.connect_wordpress()}
			</Button>
			{connecting && <WordpressConnectDialog website={brand?.website ?? ""} onClose={() => setConnecting(false)} />}
		</div>
	);
}

export function WordpressPanel(props: PanelProps) {
	const { data } = useWordpress();
	if (!data) return null;
	return (
		<Section title={m.wordpress()}>
			{data.site ? <Connected {...props} siteUrl={data.site.siteUrl} /> : <NotConnected canConnect={data.canConnect} />}
		</Section>
	);
}
