import { createFileRoute } from "@tanstack/react-router";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { AnswerLines } from "@/components/answer-lines";
import FullPageCard from "@/components/full-page-card";
import { OrganizationDirectory } from "@/components/organization-directory";
import { invalidateOrganizations, organizationsQuery } from "@/lib/organizations/queries";
import type { OrganizationSummary } from "@/lib/organizations/types";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { syncOrganizationMembershipsFn } from "@/server/organizations";

function OrganizationPickerSkeleton() {
	return (
		<FullPageCard backdrop={<AnswerLines />} title="" subtitle="">
			<div className="space-y-3">
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
			</div>
		</FullPageCard>
	);
}

export const Route = createFileRoute("/_authed/app/")({
	pendingComponent: OrganizationPickerSkeleton,
	loader: async ({ context }): Promise<OrganizationSummary[]> => {
		// Only whitelabel keeps memberships anywhere else, and asking elsewhere is
		// a round trip that returns false in front of this page's only real read.
		if (context.clientConfig?.mode === "whitelabel" && (await syncOrganizationMembershipsFn())) {
			await invalidateOrganizations(context.queryClient);
		}
		return (await context.queryClient.ensureQueryData(organizationsQuery)).organizations;
	},
	head: pageHead({
		title: m.organizations_and_brands,
		description: m.modify_organizations_or_navigate,
	}),
	component: OrganizationPickerPage,
});

function OrganizationPickerPage() {
	const organizations = Route.useLoaderData();

	if (organizations.length === 0) {
		return (
			<FullPageCard backdrop={<AnswerLines />} title={m.no_organizations()} subtitle={m.your_account_isnt_member()}>
				<p className="text-sm text-muted-foreground">{m.ask_admin_to_invite()}</p>
			</FullPageCard>
		);
	}

	return (
		<FullPageCard
			backdrop={<AnswerLines />}
			title={m.organizations_and_brands()}
			subtitle={m.pick_brand_or_organization()}
		>
			<OrganizationDirectory organizations={organizations} />
		</FullPageCard>
	);
}
