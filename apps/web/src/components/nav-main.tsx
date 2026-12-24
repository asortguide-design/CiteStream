import type { Icon } from "@tabler/icons-react";
import { Link, type LinkProps, useLocation, useRouter } from "@tanstack/react-router";
import {
	SidebarGroup,
	SidebarGroupLabel,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	useSidebar,
} from "@workspace/ui/components/sidebar";
import { activeNavHref } from "@/lib/nav-active";

export interface NavItem {
	title: string;
	link: LinkProps;
	icon?: Icon;
	exact?: boolean;
}

export interface NavGroup {
	label: string;
	items: NavItem[];
	icon?: Icon;
	/** What the group is for, under its name when it has the panel to itself. */
	hint?: string;
}

export function useResolvedNav(groups: NavGroup[]) {
	const router = useRouter();
	const { pathname } = useLocation();

	const resolved = groups.map((group) => ({
		...group,
		items: group.items.map((item) => ({ item, href: router.buildLocation(item.link).pathname })),
	}));

	const activeHref = activeNavHref(
		resolved.flatMap((group) => group.items.map(({ item, href }) => ({ href, exact: item.exact }))),
		pathname,
	);

	return { resolved, activeHref };
}

export function NavMain({ groups }: { groups: NavGroup[] }) {
	const { setOpenMobile } = useSidebar();
	const { resolved, activeHref } = useResolvedNav(groups);

	return (
		<>
			{resolved.map((group) => (
				<SidebarGroup key={group.label}>
					<SidebarGroupLabel className={group.hint ? "h-auto flex-col items-start pb-2" : undefined}>
						<span className={group.hint ? "text-base font-bold text-sidebar-foreground" : undefined}>
							{group.label}
						</span>
						{group.hint && <span className="font-normal text-muted-foreground">{group.hint}</span>}
					</SidebarGroupLabel>
					<SidebarMenu>
						{group.items.map(({ item, href }) => (
							<SidebarMenuItem key={href}>
								<SidebarMenuButton
									render={<Link {...item.link} onClick={() => setOpenMobile(false)} />}
									tooltip={item.title}
									isActive={href === activeHref}
								>
									{item.icon && <item.icon />}
									<span>{item.title}</span>
								</SidebarMenuButton>
							</SidebarMenuItem>
						))}
					</SidebarMenu>
				</SidebarGroup>
			))}
		</>
	);
}
