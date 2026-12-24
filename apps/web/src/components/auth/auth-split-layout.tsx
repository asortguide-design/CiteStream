/**
 * Shell for the signed-out pages: the public menu bar, then the form beside a worked example of what the
 * product shows. Narrow screens get the form first and the example beneath it.
 */

import { cloudPricingUrl, marketingUrl, type ReferralSource } from "@workspace/config/referrals";
import type { ReactNode } from "react";
import { AnswerExample } from "@/components/auth/answer-example";
import { PublicHeader } from "@/components/public/public-header";
import { m } from "@/paraglide/messages";

const GITHUB_URL = "https://github.com/elmohq/elmo";

interface AuthSplitLayoutProps {
	title: string;
	subtitle?: string;
	children: ReactNode;
	/** Only the hosted service has prices to show. */
	isCloud?: boolean;
	/** Tells the linked pages where a visitor came from. */
	source: ReferralSource;
}

export function AuthSplitLayout({ title, subtitle, children, isCloud, source }: AuthSplitLayoutProps) {
	const linkClass = "underline-offset-2 hover:text-foreground hover:underline";
	return (
		<div className="flex min-h-svh flex-col">
			<PublicHeader onSignIn />
			<div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
				<div className="flex justify-center px-6 py-8 sm:px-10 lg:py-12">
					<div className="flex w-full max-w-sm flex-col">
						<main className="flex flex-1 items-center py-10">
							<div className="w-full">
								<h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
								{subtitle && <p className="mt-2 text-sm text-pretty text-muted-foreground">{subtitle}</p>}
								<div className="mt-8">{children}</div>
							</div>
						</main>
						<nav
							className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
							aria-label={m.more_information()}
						>
							<a href={marketingUrl("/docs", source)} className={linkClass}>
								{m.docs()}
							</a>
							{isCloud && (
								<a href={cloudPricingUrl(source)} className={linkClass}>
									{m.pricing()}
								</a>
							)}
							<a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
								{m.github()}
							</a>
						</nav>
					</div>
				</div>
				<aside className="flex items-center border-t bg-muted px-6 py-12 sm:px-10 lg:border-t-0 lg:border-l lg:px-16">
					<AnswerExample />
				</aside>
			</div>
		</div>
	);
}
