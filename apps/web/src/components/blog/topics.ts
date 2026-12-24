import {
	IconBriefcase,
	IconBuildingStore,
	IconHome,
	IconPlane,
	IconSchool,
	IconStethoscope,
	IconToolsKitchen2,
	type Icon as IconType,
} from "@tabler/icons-react";
import type { BlogTopic, PostIcon } from "@/lib/blog";
import { m } from "@/paraglide/messages";

// Message functions, not strings, so the text is looked up when it is shown.
export const TOPIC_TEXT: Record<BlogTopic, { name: () => string; hint: () => string }> = {
	basics: { name: m.topic_basics, hint: m.topic_basics_hint },
	measure: { name: m.topic_measure, hint: m.topic_measure_hint },
	website: { name: m.topic_website, hint: m.topic_website_hint },
	industries: { name: m.topic_industries, hint: m.topic_industries_hint },
};

const ICONS: Record<PostIcon, IconType> = {
	clinic: IconStethoscope,
	home: IconHome,
	store: IconBuildingStore,
	school: IconSchool,
	food: IconToolsKitchen2,
	travel: IconPlane,
	office: IconBriefcase,
};

export const postIcon = (icon: PostIcon | undefined): IconType => ICONS[icon ?? "office"];
