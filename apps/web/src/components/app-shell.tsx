import { SidebarInset, SidebarProvider } from "@workspace/ui/components/sidebar";
import type { CSSProperties, ReactNode } from "react";

export function AppShell({
	sidebar,
	header,
	children,
}: {
	sidebar: ReactNode;
	header: ReactNode;
	children: ReactNode;
}) {
	return (
		<SidebarProvider style={{ "--sidebar-width": "17rem" } as CSSProperties}>
			{sidebar}
			<SidebarInset className="min-w-0">
				{header}
				{children}
			</SidebarInset>
		</SidebarProvider>
	);
}

export function PageContent({ children }: { children: ReactNode }) {
	return (
		<div className="flex flex-1 flex-col">
			<div className="@container/main flex flex-1 flex-col gap-2">
				<div className="flex flex-1 flex-col gap-4 p-4 md:gap-6 md:px-6 md:py-5">{children}</div>
			</div>
		</div>
	);
}
