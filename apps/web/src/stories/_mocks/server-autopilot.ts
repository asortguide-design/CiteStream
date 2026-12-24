import type { SettingsChange, WordpressForm } from "@/hooks/use-autopilot";
import type { Autopilot } from "@/server/autopilot-core";
import type { WordpressState } from "@/server/wordpress";

export const calls: { name: string; data: unknown }[] = [];
let autopilot: Autopilot;
let wordpress: WordpressState;
let connectError: string | undefined;

export function setMockAutopilot(next: { autopilot: Autopilot; wordpress: WordpressState; connectError?: string }) {
	calls.length = 0;
	({ autopilot, wordpress, connectError } = next);
}

const record =
	(name: string) =>
	async ({ data }: { data: unknown }) => {
		calls.push({ name, data });
		return { added: 1 };
	};

export const getAutopilotFn = async () => autopilot;
export const saveAutopilotFn = async ({ data }: { data: { change: SettingsChange } }) => {
	autopilot = { ...autopilot, settings: { ...autopilot.settings, ...data.change } };
};
export const queuePagesFn = record("queue");
export const removePageFn = record("remove");
export const retryPageFn = record("retry");
export const getWordpressFn = async () => wordpress;
export const connectWordpressFn = async ({ data }: { data: WordpressForm }) => {
	calls.push({ name: "connect", data });
	if (connectError) throw new Error(connectError);
	wordpress = {
		...wordpress,
		site: { siteUrl: `https://${data.url}`, username: data.username, postType: data.postType },
	};
};
export const disconnectWordpressFn = async () => {
	wordpress = { ...wordpress, site: null };
};
