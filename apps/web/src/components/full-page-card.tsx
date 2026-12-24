import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { useAuth } from "@/hooks/use-auth";
import { m } from "@/paraglide/messages";

interface FullPageCardProps {
	logoHref?: string;
	title?: string;
	subtitle?: string;
	/** Where this page sits in a longer flow. */
	steps?: ReactNode;
	children?: ReactNode;
	showBackButton?: boolean;
	backButtonHref?: string;
	backButtonText?: string;
	customBackButton?: ReactNode;
	className?: string;
	/** Decoration behind the card, filling the page. */
	backdrop?: ReactNode;
}

export default function FullPageCard({
	logoHref,
	title,
	subtitle,
	steps,
	children,
	showBackButton = false,
	backButtonHref = "/app",
	backButtonText = m.go_back(),
	customBackButton,
	className,
	backdrop,
}: FullPageCardProps) {
	const { isAuthenticated } = useAuth();
	const markHref = logoHref ?? (isAuthenticated ? "/app" : null);
	const back =
		customBackButton ??
		(showBackButton && (
			<Link to={backButtonHref} className={buttonVariants({ variant: "ghost", size: "sm" })}>
				{backButtonText}
			</Link>
		));

	return (
		<div className="relative isolate flex min-h-svh items-center justify-center overflow-hidden bg-muted p-4 sm:p-8">
			{backdrop}
			<div className={cn("relative w-full max-w-md", className)}>
				<div className="flex min-h-8 items-center justify-between gap-3">
					{markHref ? (
						<Link to={markHref} aria-label={m.go_to_your_organizations()}>
							<Logo />
						</Link>
					) : (
						<Logo />
					)}
					{back}
				</div>
				<main className="mt-5 rounded-lg border bg-card p-5 sm:p-7">
					{steps && <div className="mb-6">{steps}</div>}
					{title && <h1 className="text-xl font-semibold tracking-tight text-balance break-words">{title}</h1>}
					{subtitle && <p className="mt-1.5 text-sm text-pretty text-muted-foreground">{subtitle}</p>}
					{children && <div className={title || subtitle ? "mt-6" : undefined}>{children}</div>}
				</main>
			</div>
		</div>
	);
}
