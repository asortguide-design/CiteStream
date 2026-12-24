import { Link } from "@tanstack/react-router";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	useSidebar,
} from "@workspace/ui/components/sidebar";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { DemoModePill } from "@/components/demo-mode-pill";
import { BrandMark, hasCustomBranding, Logo } from "@/components/logo";
import { NavAppInfo } from "@/components/nav-app-info";
import { type NavGroup, NavMain, useResolvedNav } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import { SiteIcon } from "@/components/site-icon";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { useLooseRouteContext, useViewer } from "@/hooks/use-route-context";
import { adminNavItems } from "@/lib/admin-nav";
import { brandNavGroups, organizationNavGroups } from "@/lib/shell-nav";
import type { ShellScope } from "@/lib/shell-scope";
import { m } from "@/paraglide/messages";

export type AppSidebarProps = ShellScope;

export function AppSidebar({ section, organization, brand }: AppSidebarProps) {
	const { isAdmin, hasReportAccess } = useViewer();
	const features = useDeploymentFeatures();
	const mode = useLooseRouteContext().clientConfig?.mode;
	// Reports are disabled entirely in cloud; hide the nav entry there.
	const reportsEnabled = features?.reportGeneration ?? true;

	// A gate page offers no destinations: every link would either 404 or bounce
	// the user straight back to the gate.
	const adminItems = section === "account" ? [] : adminNavItems({ isAdmin, hasReportAccess, reportsEnabled });
	const footer = (
		<SidebarFooter>
			<NavUser showOrganizations={section !== "account"} adminItems={section === "admin" ? [] : adminItems} />
			<NavAppInfo />
		</SidebarFooter>
	);

	if (section === "brand" && organization && brand) {
		return (
			<Sidebar>
				<StagedNav
					groups={brandNavGroups(organization, brand)}
					header={<BrandHeader brand={brand} />}
					footer={footer}
				/>
			</Sidebar>
		);
	}

	const groups: NavGroup[] = [
		...(section === "organization" && organization ? organizationNavGroups(organization, features, mode) : []),
		...(section === "admin" && adminItems.length > 0 ? [{ label: m.admin(), items: adminItems }] : []),
	];

	return (
		<Sidebar>
			<SidebarHeader>
				<ProductHeader linked={section !== "account"} />
			</SidebarHeader>
			<SidebarContent>
				<NavMain groups={groups} />
			</SidebarContent>
			{footer}
		</Sidebar>
	);
}

function ProductHeader({ linked }: { linked: boolean }) {
	const { setOpenMobile } = useSidebar();
	const brandmark = (
		<>
			<Logo iconClassName="size-6!" />
			<div className="ml-auto">
				<DemoModePill />
			</div>
		</>
	);
	return (
		<SidebarMenu>
			<SidebarMenuItem>
				{/* On a gate page the mark still says whose product this is, but it
				    leads nowhere — /app would redirect right back here. */}
				{linked ? (
					<SidebarMenuButton size="lg" render={<Link to="/app" onClick={() => setOpenMobile(false)} />}>
						{brandmark}
					</SidebarMenuButton>
				) : (
					<div className="flex items-center gap-2 p-2">{brandmark}</div>
				)}
			</SidebarMenuItem>
		</SidebarMenu>
	);
}

function BrandHeader({ brand }: { brand: NonNullable<ShellScope["brand"]> }) {
	return (
		<div className="flex h-13 shrink-0 items-center gap-2.5 border-b border-sidebar-border px-4">
			<SiteIcon domain={brand.website} />
			<span className="min-w-0 truncate font-semibold">{brand.name}</span>
			<div className="ml-auto">
				<DemoModePill />
			</div>
		</div>
	);
}

/**
 * The stages stand on a rail and one stage's pages fill the panel, so every page
 * is in view on a short laptop screen without scrolling the navigation.
 */
function StagedNav({
	groups,
	header,
	footer,
}: {
	groups: NavGroup[];
	header: React.ReactNode;
	footer: React.ReactNode;
}) {
	const { setOpenMobile } = useSidebar();
	const { resolved, activeHref } = useResolvedNav(groups);
	const current = Math.max(
		0,
		resolved.findIndex((group) => group.items.some(({ href }) => href === activeHref)),
	);
	const [opened, setOpened] = useState<{ index: number; from: string } | null>(null);
	// Arriving on a page always shows that page's stage; opening another only lasts until then.
	const shown = opened?.from === activeHref ? Math.min(opened.index, groups.length - 1) : current;
	const branding = useLooseRouteContext().clientConfig?.branding;

	return (
		<div className="flex min-h-0 flex-1">
			<nav aria-label={m.sections()} className="flex w-17 shrink-0 flex-col items-stretch bg-rail text-rail-foreground">
				<Link
					to="/app"
					onClick={() => setOpenMobile(false)}
					aria-label={m.all_brands()}
					title={m.all_brands()}
					className="mb-2 grid h-13 place-items-center hover:bg-rail-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marker"
				>
					{hasCustomBranding(branding) ? (
						<img
							src={branding?.icon}
							alt={m.name_logo({ name: branding?.name ?? "" })}
							className="size-6 object-contain"
						/>
					) : (
						<BrandMark className="size-7" />
					)}
				</Link>
				{groups.map((group, index) => (
					<button
						key={group.label}
						type="button"
						aria-pressed={index === shown}
						onClick={() => setOpened({ index, from: activeHref })}
						className="group flex flex-col items-center gap-1 px-1.5 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-marker"
					>
						<span
							className={cn(
								"grid h-8 w-11 place-items-center rounded-md",
								index === shown
									? "bg-marker text-marker-foreground"
									: "text-rail-muted group-hover:bg-rail-accent group-hover:text-rail-foreground",
							)}
						>
							{group.icon && <group.icon className="size-5" stroke={1.75} />}
						</span>
						<span
							className={index === shown ? "text-rail-foreground" : "text-rail-muted group-hover:text-rail-foreground"}
						>
							{group.label}
						</span>
					</button>
				))}
			</nav>
			<div className="flex min-w-0 flex-1 flex-col">
				{header}
				<SidebarContent>
					<NavMain groups={groups.slice(shown, shown + 1)} />
				</SidebarContent>
				{footer}
			</div>
		</div>
	);
}
