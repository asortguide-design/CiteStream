import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import { Spinner } from "@workspace/ui/components/spinner";
import { m } from "@/paraglide/messages";

/** Shown in a result's place while a check runs, or when it failed or doesn't exist. */
export function CheckNotice({
	title,
	body,
	again,
	busy,
}: {
	title: string;
	body: string;
	/** Offers a new check. */
	again?: boolean;
	busy?: boolean;
}) {
	return (
		<div role={busy ? "status" : undefined} className="py-10">
			{busy && <Spinner className="mb-5 size-7" />}
			<h1 className="text-3xl font-bold tracking-tight text-balance break-words">{title}</h1>
			<p className="mt-3 max-w-[58ch] text-lg text-pretty text-muted-foreground">{body}</p>
			{again && (
				<Link to="/check" className={buttonVariants({ className: "mt-7" })}>
					{m.check_your_brand()}
				</Link>
			)}
		</div>
	);
}
