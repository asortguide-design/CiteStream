/**
 * Header for the free AI Check pages. Visitors arrive here from a shared link without an account,
 * so it carries only the logo and one way in: the app for members, the sign-in page for the rest.
 */
import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { m } from "@/paraglide/messages";

export function CheckLayout({ signedIn = false, children }: { signedIn?: boolean; children: ReactNode }) {
	return (
		<div className="flex min-h-svh flex-col">
			<header className="border-b">
				<div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
					<Link to="/check" className="rounded-md">
						<Logo />
					</Link>
					{signedIn ? (
						<Link to="/app" className={buttonVariants({ variant: "outline", size: "sm" })}>
							{m.check_open_app()}
						</Link>
					) : (
						<Link to="/auth/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
							{m.sign_in()}
						</Link>
					)}
				</div>
			</header>
			<main className="flex-1">{children}</main>
		</div>
	);
}
