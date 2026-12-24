import {
	IconAdjustments,
	IconArrowsDiff,
	IconBolt,
	IconBook,
	IconBriefcase,
	IconBuilding,
	IconBuildings,
	IconCalendarBolt,
	IconChartBar,
	IconCode,
	IconCoins,
	IconCpu,
	IconCreditCard,
	IconDashboard,
	IconDatabase,
	IconEar,
	IconHistory,
	IconKey,
	IconLayoutKanban,
	IconLink,
	IconLinkPlus,
	IconListDetails,
	IconListSearch,
	IconMail,
	IconMasksTheater,
	IconMessages,
	IconMoodSmile,
	IconPencil,
	IconPhoto,
	IconPlugConnected,
	IconPresentation,
	IconReport,
	IconRosetteDiscountCheck,
	IconRoute,
	IconSchool,
	IconSearch,
	IconSitemap,
	IconSparkles,
	IconSpeakerphone,
	IconStethoscope,
	IconTarget,
	IconTrendingUp,
	IconUsers,
	IconWorld,
} from "@tabler/icons-react";
import type { DeploymentMode, FeaturesConfig } from "@workspace/config/types";
import { brandLinkParams, orgLinkParams } from "@workspace/lib/app-urls";
import type { Brand } from "@workspace/lib/db/schema";
import type { NavGroup, NavItem } from "@/components/nav-main";
import type { OrganizationSummary } from "@/lib/organizations/types";
import { m } from "@/paraglide/messages";

export function organizationNavGroups(
	organization: OrganizationSummary,
	features?: FeaturesConfig,
	mode?: DeploymentMode,
): NavGroup[] {
	const params = orgLinkParams(organization);
	const items: NavItem[] = [
		{
			title: m.organization(),
			link: { to: "/app/org/$org/settings", params },
			icon: IconBriefcase,
			exact: true,
		},
		{ title: m.brands(), link: { to: "/app/org/$org/settings/brands", params }, icon: IconBuildings },
	];

	items.push(
		{ title: m.client_pitches(), link: { to: "/app/org/$org/settings/pitches", params }, icon: IconPresentation },
		{ title: m.report_branding(), link: { to: "/app/org/$org/settings/report-branding", params }, icon: IconPhoto },
	);

	if (features?.teamInvites) {
		items.push({ title: m.team(), link: { to: "/app/org/$org/settings/members", params }, icon: IconUsers });
	}

	if (features?.billing) {
		items.push({
			title: m.billing(),
			link: { to: "/app/org/$org/settings/billing", params },
			icon: IconCreditCard,
		});
	}

	items.push({ title: m.api_keys(), link: { to: "/app/org/$org/settings/api-keys", params }, icon: IconKey });

	const docs: NavItem[] = [
		{ title: "API", link: { to: "/app/org/$org/settings/api", params }, icon: IconCode },
		{ title: "MCP", link: { to: "/app/org/$org/settings/mcp", params }, icon: IconPlugConnected },
	];

	// The skill is Elmo's, and whitelabel deployments never point users at Elmo.
	if (mode !== "whitelabel") {
		docs.push({ title: m.skill(), link: { to: "/app/org/$org/settings/skill", params }, icon: IconSchool });
	}

	return [
		{ label: m.organization_settings(), items },
		{ label: m.docs(), items: docs },
	];
}

export function brandNavGroups(organization: OrganizationSummary, brand: Brand): NavGroup[] {
	const params = brandLinkParams(organization, brand);
	const overview: NavItem = {
		title: m.overview(),
		link: { to: "/app/org/$org/brand/$brand", params },
		icon: IconDashboard,
		exact: true,
	};
	const listen = { label: m.stage_listen(), hint: m.stage_listen_hint(), icon: IconEar };

	if (!brand.onboarded) return [{ ...listen, items: [overview] }];

	return [
		{
			...listen,
			items: [
				overview,
				{ title: m.what_changed(), link: { to: "/app/org/$org/brand/$brand/changes", params }, icon: IconArrowsDiff },
				{ title: m.visibility(), link: { to: "/app/org/$org/brand/$brand/visibility", params }, icon: IconChartBar },
				{
					title: m.share_of_voice(),
					link: { to: "/app/org/$org/brand/$brand/share-of-voice", params },
					icon: IconSpeakerphone,
				},
				{ title: m.sentiment(), link: { to: "/app/org/$org/brand/$brand/sentiment", params }, icon: IconMoodSmile },
				{ title: m.responses(), link: { to: "/app/org/$org/brand/$brand/responses", params }, icon: IconMessages },
				{
					title: m.query_fan_out(),
					link: { to: "/app/org/$org/brand/$brand/query-fan-out", params },
					icon: IconSitemap,
				},
				{ title: m.citations(), link: { to: "/app/org/$org/brand/$brand/citations", params }, icon: IconLink },
				{ title: m.markets(), link: { to: "/app/org/$org/brand/$brand/markets", params }, icon: IconWorld },
				{ title: m.personas(), link: { to: "/app/org/$org/brand/$brand/personas", params }, icon: IconMasksTheater },
			],
		},
		{
			label: m.stage_search(),
			hint: m.stage_search_hint(),
			icon: IconSearch,
			items: [
				{
					title: m.google_ai_overviews(),
					link: { to: "/app/org/$org/brand/$brand/ai-overviews", params },
					icon: IconSparkles,
				},
				{ title: m.keywords(), link: { to: "/app/org/$org/brand/$brand/keywords", params }, icon: IconListSearch },
				{ title: m.backlinks(), link: { to: "/app/org/$org/brand/$brand/backlinks", params }, icon: IconLinkPlus },
				{
					title: m.data_sources(),
					link: { to: "/app/org/$org/brand/$brand/search-sources", params },
					icon: IconDatabase,
				},
			],
		},
		{
			label: m.stage_act(),
			hint: m.stage_act_hint(),
			icon: IconBolt,
			items: [
				{ title: m.action_board(), link: { to: "/app/org/$org/brand/$brand/actions", params }, icon: IconLayoutKanban },
				{
					title: m.opportunities(),
					link: { to: "/app/org/$org/brand/$brand/opportunities", params },
					icon: IconTarget,
				},
				{ title: m.content_studio(), link: { to: "/app/org/$org/brand/$brand/content", params }, icon: IconPencil },
				{
					title: m.autopilot(),
					link: { to: "/app/org/$org/brand/$brand/autopilot", params },
					icon: IconCalendarBolt,
				},
				{ title: m.outreach(), link: { to: "/app/org/$org/brand/$brand/outreach", params }, icon: IconMail },
				{
					title: m.site_health(),
					link: { to: "/app/org/$org/brand/$brand/site-health", params },
					icon: IconStethoscope,
				},
				{
					title: m.fact_check(),
					link: { to: "/app/org/$org/brand/$brand/fact-check", params },
					icon: IconRosetteDiscountCheck,
				},
			],
		},
		{
			label: m.stage_prove(),
			hint: m.stage_prove_hint(),
			icon: IconTrendingUp,
			items: [
				{ title: m.reports(), link: { to: "/app/org/$org/brand/$brand/reports", params }, icon: IconReport },
				{ title: m.prompt_value(), link: { to: "/app/org/$org/brand/$brand/value", params }, icon: IconCoins },
				{ title: m.ai_traffic(), link: { to: "/app/org/$org/brand/$brand/traffic", params }, icon: IconRoute },
				{ title: m.activity(), link: { to: "/app/org/$org/brand/$brand/activity", params }, icon: IconHistory },
			],
		},
		{
			label: m.stage_setup(),
			hint: m.stage_setup_hint(),
			icon: IconAdjustments,
			items: [
				{ title: m.brand(), link: { to: "/app/org/$org/brand/$brand/settings/brand", params }, icon: IconBuilding },
				{
					title: m.competitors(),
					link: { to: "/app/org/$org/brand/$brand/settings/competitors", params },
					icon: IconBuildings,
				},
				{
					title: m.prompts(),
					link: { to: "/app/org/$org/brand/$brand/settings/prompts", params },
					icon: IconListDetails,
				},
				{ title: m.llms(), link: { to: "/app/org/$org/brand/$brand/settings/llms", params }, icon: IconCpu },
				{
					title: m.knowledge_base(),
					link: { to: "/app/org/$org/brand/$brand/settings/knowledge", params },
					icon: IconBook,
				},
			],
		},
	];
}
