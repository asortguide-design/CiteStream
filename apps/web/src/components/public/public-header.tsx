/**
 * The menu bar on pages anyone can open: the free check, the blog, city leaderboards and sign-in.
 * The app itself never shows it. The dropdowns fill themselves from the blog's files, so a new
 * post appears here without touching this file. To add a plain link, such as Pricing, copy the Blog one
 * in both DesktopMenu and PhoneMenu.
 */
import { IconArrowRight, IconMenu2 } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import {
	NavigationMenu,
	NavigationMenuContent,
	NavigationMenuItem,
	NavigationMenuLink,
	NavigationMenuList,
	NavigationMenuTrigger,
} from "@workspace/ui/components/navigation-menu";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@workspace/ui/components/sheet";
import { cn } from "@workspace/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { postIcon, TOPIC_TEXT } from "@/components/blog/topics";
import { Logo } from "@/components/logo";
import { useLooseRouteContext } from "@/hooks/use-route-context";
import type { BlogTopic, PostSummary } from "@/lib/blog";
import { publicMenuQuery } from "@/lib/public-menu";
import { m } from "@/paraglide/messages";

const GUIDE_TOPICS = ["basics", "measure", "website"] as const satisfies readonly BlogTopic[];
const POSTS_PER_TOPIC = 4;

/** The highlighter runs under whichever item is open or current. */
const barItem =
	"h-16 rounded-none bg-transparent px-3 text-[0.9375rem] font-medium hover:bg-transparent hover:text-primary focus:bg-transparent data-popup-open:bg-transparent data-popup-open:text-primary data-popup-open:shadow-[inset_0_-4px_0_var(--marker)] data-popup-open:hover:bg-transparent data-popup-open:focus:bg-transparent";
const barLink = cn(
	barItem,
	"flex flex-row items-center data-active:bg-transparent data-active:shadow-[inset_0_-4px_0_var(--marker)] data-active:hover:bg-transparent",
);

export function usePublicMenu() {
	const { data } = useQuery(publicMenuQuery);
	const posts = data?.posts ?? [];
	const on = (topic: BlogTopic) => posts.filter((post) => post.topic === topic).slice(0, POSTS_PER_TOPIC);
	return {
		guides: GUIDE_TOPICS.map((topic) => ({ topic, posts: on(topic) })).filter((group) => group.posts.length > 0),
		industries: on("industries"),
		hasPosts: posts.length > 0,
		hasBoards: data?.hasBoards ?? false,
		hasCheck: useLooseRouteContext().clientConfig?.brandCheck ?? false,
	};
}

type Menu = ReturnType<typeof usePublicMenu>;

export function PublicHeader({ signedIn = false, onSignIn = false }: { signedIn?: boolean; onSignIn?: boolean }) {
	const menu = usePublicMenu();
	const pathname = useLocation({ select: (location) => location.pathname });
	const showCheck = menu.hasCheck && pathname !== "/check";
	return (
		<header className="sticky top-0 z-40 border-b bg-background print:hidden">
			<div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5 sm:px-8">
				<Link to={menu.hasPosts ? "/blog" : "/"} search={{}} className="mr-auto rounded-md lg:mr-6">
					<Logo />
				</Link>
				<DesktopMenu menu={menu} pathname={pathname} />
				{signedIn ? (
					<Link to="/app" className={buttonVariants({ variant: "outline", size: "sm" })}>
						{m.check_open_app()}
					</Link>
				) : (
					!onSignIn && (
						<Link
							to="/auth/login"
							className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden sm:inline-flex")}
						>
							{m.sign_in()}
						</Link>
					)
				)}
				{showCheck && (
					<Link to="/check" search={{ ref: "menu" }} className={buttonVariants({ size: "sm" })}>
						{m.free_ai_check()}
					</Link>
				)}
				<PhoneMenu menu={menu} canSignIn={!signedIn && !onSignIn} />
			</div>
		</header>
	);
}

function DesktopMenu({ menu, pathname }: { menu: Menu; pathname: string }) {
	return (
		<NavigationMenu aria-label={m.public_menu()} className="mr-auto hidden lg:flex">
			<NavigationMenuList className="gap-0">
				{menu.guides.length > 0 && (
					<NavigationMenuItem>
						<NavigationMenuTrigger className={barItem}>{m.guides()}</NavigationMenuTrigger>
						<NavigationMenuContent className="p-0">
							<GuidesPanel menu={menu} />
						</NavigationMenuContent>
					</NavigationMenuItem>
				)}
				{menu.industries.length > 0 && (
					<NavigationMenuItem>
						<NavigationMenuTrigger className={barItem}>{m.industries()}</NavigationMenuTrigger>
						<NavigationMenuContent className="p-0">
							<IndustriesPanel menu={menu} />
						</NavigationMenuContent>
					</NavigationMenuItem>
				)}
				{menu.hasBoards && (
					<NavigationMenuItem>
						<NavigationMenuLink active={pathname.startsWith("/top")} className={barLink} render={<Link to="/top" />}>
							{m.city_boards()}
						</NavigationMenuLink>
					</NavigationMenuItem>
				)}
				{menu.hasPosts && (
					<NavigationMenuItem>
						<NavigationMenuLink
							active={pathname.startsWith("/blog")}
							className={barLink}
							render={<Link to="/blog" search={{}} />}
						>
							{m.blog()}
						</NavigationMenuLink>
					</NavigationMenuItem>
				)}
			</NavigationMenuList>
		</NavigationMenu>
	);
}

function PanelLink({ post, children }: { post: PostSummary; children: ReactNode }) {
	return (
		<NavigationMenuLink
			closeOnClick
			className="-mx-2 flex-row items-start gap-3 rounded-md px-2 py-2 text-[0.9375rem] leading-snug"
			render={<Link to="/blog/$slug" params={{ slug: post.slug }} />}
		>
			{children}
		</NavigationMenuLink>
	);
}

function AllLink({ topic, children }: { topic?: BlogTopic; children: ReactNode }) {
	return (
		<NavigationMenuLink
			closeOnClick
			className="-mx-2 w-fit flex-row items-center gap-1.5 px-2 py-1.5 font-medium text-primary"
			render={<Link to="/blog" search={topic ? { topic } : {}} />}
		>
			{children}
			<IconArrowRight className="size-4 text-current" aria-hidden="true" />
		</NavigationMenuLink>
	);
}

function GuidesPanel({ menu }: { menu: Menu }) {
	return (
		<div className="flex w-[62rem] max-w-[calc(100vw-4rem)]">
			<div className="flex flex-1 flex-col px-7 py-6">
				<div className="grid flex-1 grid-cols-3 gap-x-8">
					{menu.guides.map(({ topic, posts }) => (
						<section key={topic}>
							<h2 className="font-semibold">{TOPIC_TEXT[topic].name()}</h2>
							<p className="mt-0.5 text-sm text-pretty text-muted-foreground">{TOPIC_TEXT[topic].hint()}</p>
							<ul className="mt-3 border-t pt-2">
								{posts.map((post) => (
									<li key={post.slug}>
										<PanelLink post={post}>{post.menu ?? post.title}</PanelLink>
									</li>
								))}
							</ul>
						</section>
					))}
				</div>
				<div className="mt-3">
					<AllLink>{m.all_guides()}</AllLink>
				</div>
			</div>
			{menu.hasCheck && <CheckPromo title={m.promo_guides_title()} />}
		</div>
	);
}

function IndustriesPanel({ menu }: { menu: Menu }) {
	return (
		<div className="flex w-[40rem] max-w-[calc(100vw-4rem)]">
			<div className="flex-1 px-7 py-6">
				<ul className="space-y-1">
					{menu.industries.map((post) => {
						const PostIcon = postIcon(post.icon);
						return (
							<li key={post.slug}>
								<PanelLink post={post}>
									<PostIcon className="size-5 shrink-0 text-primary" stroke={1.75} aria-hidden="true" />
									{post.menu ?? post.title}
								</PanelLink>
							</li>
						);
					})}
				</ul>
				<div className="mt-3 border-t pt-3">
					<AllLink topic="industries">{m.all_industry_guides()}</AllLink>
				</div>
			</div>
			{menu.hasCheck && <CheckPromo title={m.promo_industries_title()} />}
		</div>
	);
}

function CheckPromo({ title }: { title: string }) {
	return (
		<div className="flex w-64 shrink-0 flex-col items-start bg-rail p-6 text-rail-foreground">
			<p className="text-xl leading-tight font-bold tracking-tight text-balance">{title}</p>
			<p className="mt-2 text-sm text-pretty text-rail-muted">{m.promo_body()}</p>
			<NavigationMenuLink
				closeOnClick
				className="mt-5 flex-row items-center rounded-md bg-marker px-3.5 py-2 font-semibold text-marker-foreground hover:bg-marker/90 hover:text-marker-foreground focus:bg-marker focus:text-marker-foreground"
				render={<Link to="/check" search={{ ref: "menu" }} />}
			>
				{m.free_ai_check()}
			</NavigationMenuLink>
		</div>
	);
}

const phoneLink = "block py-2 text-base";

function PhoneMenu({ menu, canSignIn }: { menu: Menu; canSignIn: boolean }) {
	const [open, setOpen] = useState(false);
	if (!menu.hasPosts && !menu.hasBoards && !canSignIn) return null;
	const close = () => setOpen(false);
	const groups = [...menu.guides, { topic: "industries" as const, posts: menu.industries }].filter(
		(group) => group.posts.length > 0,
	);
	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetTrigger
				render={<Button variant="ghost" size="icon" className="-mr-2 lg:hidden" aria-label={m.open_menu()} />}
			>
				<IconMenu2 />
			</SheetTrigger>
			<SheetContent className="w-[88%] gap-0 overflow-y-auto">
				<SheetHeader className="border-b px-5">
					<SheetTitle>{m.public_menu()}</SheetTitle>
					<SheetDescription className="sr-only">{m.menu_description()}</SheetDescription>
				</SheetHeader>
				<nav aria-label={m.public_menu()} className="divide-y px-5 pb-8">
					<ul className="py-3 font-semibold">
						{menu.hasPosts && (
							<li>
								<Link to="/blog" search={{}} onClick={close} className={phoneLink}>
									{m.blog()}
								</Link>
							</li>
						)}
						{menu.hasCheck && (
							<li>
								<Link to="/check" search={{ ref: "menu" }} onClick={close} className={phoneLink}>
									{m.free_ai_check()}
								</Link>
							</li>
						)}
						{menu.hasBoards && (
							<li>
								<Link to="/top" onClick={close} className={phoneLink}>
									{m.city_boards()}
								</Link>
							</li>
						)}
						{canSignIn && (
							<li>
								<Link to="/auth/login" onClick={close} className={phoneLink}>
									{m.sign_in()}
								</Link>
							</li>
						)}
					</ul>
					{groups.map(({ topic, posts }) => (
						<section key={topic} className="py-4">
							<h2 className="text-sm font-medium text-muted-foreground">{TOPIC_TEXT[topic].name()}</h2>
							<ul className="mt-1">
								{posts.map((post) => (
									<li key={post.slug}>
										<Link to="/blog/$slug" params={{ slug: post.slug }} onClick={close} className={phoneLink}>
											{post.menu ?? post.title}
										</Link>
									</li>
								))}
							</ul>
						</section>
					))}
				</nav>
			</SheetContent>
		</Sheet>
	);
}
