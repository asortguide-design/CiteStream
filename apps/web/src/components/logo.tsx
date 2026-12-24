import { useRouteContext } from "@tanstack/react-router";
import { DEFAULT_APP_ICON, DEFAULT_APP_NAME } from "@workspace/config/constants";
import type { ClientConfig } from "@workspace/config/types";
import { cn } from "@workspace/ui/lib/utils";
import type { ComponentPropsWithoutRef } from "react";
import { m } from "@/paraglide/messages";

interface LogoProps extends ComponentPropsWithoutRef<"div"> {
	iconClassName?: string;
	textClassName?: string;
}

export function hasCustomBranding(branding: { icon?: string; name?: string } | undefined) {
	return (
		Boolean(branding?.icon && branding?.name) &&
		(branding?.icon !== DEFAULT_APP_ICON || branding?.name !== DEFAULT_APP_NAME)
	);
}

/** A citation's brackets around a highlighter stroke. */
export function BrandMark({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 32 32" className={cn("size-6 shrink-0", className)} aria-hidden="true">
			<path d="M6.5 12.2 26 9.6l-.6 10.6-19.4 2.4z" fill="var(--marker)" />
			<path d="M11 4H5v24h6M21 4h6v24h-6" fill="none" stroke="currentColor" strokeWidth="3.2" />
		</svg>
	);
}

export function Logo({ className, iconClassName, textClassName, ...props }: LogoProps) {
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	const branding = context.clientConfig?.branding;

	if (!hasCustomBranding(branding)) {
		return (
			<div {...props} className={cn("flex items-center gap-2", className)}>
				<BrandMark className={iconClassName} />
				<span className={cn("text-lg font-bold tracking-tight", textClassName)}>{DEFAULT_APP_NAME}</span>
			</div>
		);
	}

	return (
		<div {...props} className={cn("flex items-center gap-2", className)}>
			{branding?.icon && (
				<img
					src={branding.icon}
					alt={m.name_logo({ name: branding.name })}
					className={cn("size-5", iconClassName)}
					fetchPriority="low"
				/>
			)}
			<span className={cn("text-base font-semibold", textClassName)}>{branding?.name}</span>
		</div>
	);
}
