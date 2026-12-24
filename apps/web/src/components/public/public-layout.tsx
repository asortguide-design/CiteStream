/** Menu bar on top, footer below, for every page that opens without an account. */
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { TOPIC_TEXT } from "@/components/blog/topics";
import { Logo } from "@/components/logo";
import { PublicHeader, usePublicMenu } from "@/components/public/public-header";
import { BLOG_TOPICS } from "@/lib/blog";
import { m } from "@/paraglide/messages";

const footerLink = "underline-offset-4 hover:text-foreground hover:underline";

export function PublicLayout({ signedIn = false, children }: { signedIn?: boolean; children: ReactNode }) {
	return (
		<div className="flex min-h-svh flex-col">
			<PublicHeader signedIn={signedIn} />
			<main className="flex-1">{children}</main>
			<PublicFooter signedIn={signedIn} />
		</div>
	);
}

function PublicFooter({ signedIn }: { signedIn: boolean }) {
	const { hasPosts, hasBoards, hasCheck } = usePublicMenu();
	return (
		<footer className="border-t bg-muted text-sm text-muted-foreground print:hidden">
			<div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-16 gap-y-8 px-5 py-10 sm:px-8">
				<div className="max-w-xs">
					<Logo className="text-foreground" />
					<p className="mt-3 text-pretty">{m.public_tagline()}</p>
				</div>
				<nav aria-label={m.public_footer()} className="flex flex-wrap gap-x-16 gap-y-8">
					{hasPosts && (
						<div>
							<h2 className="font-semibold text-foreground">{m.guides()}</h2>
							<ul className="mt-3 space-y-2">
								{BLOG_TOPICS.map((topic) => (
									<li key={topic}>
										<Link to="/blog" search={{ topic }} className={footerLink}>
											{TOPIC_TEXT[topic].name()}
										</Link>
									</li>
								))}
							</ul>
						</div>
					)}
					<div>
						<h2 className="font-semibold text-foreground">{m.explore()}</h2>
						<ul className="mt-3 space-y-2">
							{hasCheck && (
								<li>
									<Link to="/check" search={{ ref: "footer" }} className={footerLink}>
										{m.free_ai_check()}
									</Link>
								</li>
							)}
							{hasBoards && (
								<li>
									<Link to="/top" className={footerLink}>
										{m.city_boards()}
									</Link>
								</li>
							)}
							<li>
								<Link to={signedIn ? "/app" : "/auth/login"} className={footerLink}>
									{signedIn ? m.check_open_app() : m.sign_in()}
								</Link>
							</li>
						</ul>
					</div>
				</nav>
			</div>
		</footer>
	);
}
