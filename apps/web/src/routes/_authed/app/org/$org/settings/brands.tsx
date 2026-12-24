import { IconChevronRight } from "@tabler/icons-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import { OrganizationRowIcon } from "@/components/organization-row-icon";
import { PageHeader } from "@/components/page-header";
import { useOrganization } from "@/hooks/use-organizations";
import { organizationTree } from "@/lib/organizations/tree";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_authed/app/org/$org/settings/brands")({
	staticData: { crumb: m.brands },
	head: pageHead({ description: m.the_brands_this_organization }),
	component: OrganizationBrandsPage,
});

function OrganizationBrandsPage() {
	const organization = useOrganization();
	const { children } = organizationTree(organization);
	const brands = children.filter((row) => row.kind === "brand");
	const others = children.filter((row) => row.kind !== "brand");

	return (
		<PageHeader title={m.brands()} subtitle={m.the_brands_this_organization()}>
			<div className="max-w-2xl space-y-4">
				{organization.brands.length === 0 && <p className="text-sm text-muted-foreground">{m.no_brands_yet()}</p>}
				{brands.length > 0 && (
					<ul className="divide-y overflow-hidden rounded-lg border">
						{brands.map((row) => (
							<li key={row.key}>
								<Link {...row.link} className="flex items-center gap-3 px-4 py-3 text-sm font-medium hover:bg-accent">
									<OrganizationRowIcon row={row} size="md" />
									<span className="min-w-0 flex-1 truncate">{row.label}</span>
									<IconChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
								</Link>
							</li>
						))}
					</ul>
				)}
				{others.map((row) => (
					<Link key={row.key} {...row.link} className={buttonVariants({ variant: "outline" })}>
						<OrganizationRowIcon row={row} size="xs" />
						{row.label}
					</Link>
				))}
				{organization.brandCreation.kind === "denied" && (
					<p className="text-sm text-muted-foreground">{organization.brandCreation.message}</p>
				)}
			</div>
		</PageHeader>
	);
}
