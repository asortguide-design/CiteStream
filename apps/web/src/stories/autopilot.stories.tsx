import type { Meta, StoryObj } from "@storybook/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@workspace/ui/components/tooltip";
import { useState } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { AutopilotScreen } from "@/components/act/autopilot-screen";
import type { Autopilot, PlannedPageSummary } from "@/server/autopilot-core";
import { calls, setMockAutopilot } from "./_mocks/server-autopilot";
import { setMockBrand } from "./_mocks/use-brands";

const page = (id: string, extra: Partial<PlannedPageSummary> = {}): PlannedPageSummary => ({
	id,
	status: "queued",
	format: "guide",
	question: `question ${id}`,
	fromSignal: false,
	draft: null,
	...extra,
});
const empty: Autopilot = {
	settings: { planOn: true, pagesPerDay: 2, signalsOn: true, signalDrafts: false, signalsCheckedAt: null },
	waiting: [],
	written: [],
	startedToday: 0,
	signals: [],
};

function Page() {
	const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
	return (
		<QueryClientProvider client={client}>
			<TooltipProvider>
				<div className="min-h-svh bg-background p-6 text-foreground">
					<AutopilotScreen />
				</div>
			</TooltipProvider>
		</QueryClientProvider>
	);
}

const meta: Meta<typeof Page> = {
	title: "Act/Autopilot",
	component: Page,
	parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof Page>;

const show = (autopilot: Partial<Autopilot>, connectError?: string) => () => {
	setMockBrand({ id: "acme", name: "Acme", website: "https://acme.example" });
	setMockAutopilot({
		autopilot: { ...empty, ...autopilot },
		wordpress: { site: null, canConnect: true },
		connectError,
	});
};

export const NothingPlanned: Story = {
	beforeEach: show({}),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByText("Nothing in the plan yet");
		await userEvent.click(canvas.getByRole("switch", { name: "Daily Plan" }));
		await canvas.findByText(/Nothing is written until you turn this on/);
	},
};

export const PagesWaiting: Story = {
	beforeEach: show({
		startedToday: 2,
		waiting: [page("a", { status: "writing" }), page("b"), page("c", { status: "failed", question: null })],
	}),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByText(/Today's pages are done/);
		await expect(canvas.queryByRole("button", { name: 'Remove "question a" from the plan' })).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "Try Again" }));
		await userEvent.click(canvas.getByRole("button", { name: 'Remove "question b" from the plan' }));
		await waitFor(() => expect(calls.map((call) => call.name)).toEqual(["retry", "remove"]));
	},
};

async function connect(canvasElement: HTMLElement) {
	await userEvent.click(await within(canvasElement).findByRole("button", { name: "Connect WordPress" }));
	const dialog = within(await screen.findByRole("dialog"));
	const address = dialog.getByLabelText("Site Address");
	await userEvent.clear(address);
	await userEvent.type(address, "acme.example");
	await userEvent.type(dialog.getByLabelText("WordPress Username"), "editor");
	await userEvent.type(dialog.getByLabelText("Application Password"), "abcd efgh");
	await userEvent.click(dialog.getByRole("button", { name: "Connect" }));
	return dialog;
}

export const ConnectingWordpress: Story = {
	beforeEach: show({}),
	play: async ({ canvasElement }) => {
		await connect(canvasElement);
		await within(canvasElement).findByText("Connected to acme.example");
	},
};

export const WordpressRefuses: Story = {
	beforeEach: show({}, "WordPress didn't accept that password."),
	play: async ({ canvasElement }) => {
		const dialog = await connect(canvasElement);
		await dialog.findByText("WordPress didn't accept that password.");
	},
};
