import type { Meta, StoryObj } from "@storybook/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@workspace/ui/components/tooltip";
import { type ComponentType, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Route as FactCheckRoute } from "@/routes/_authed/app/org/$org/brand/$brand/fact-check";
import { Route as PersonasRoute } from "@/routes/_authed/app/org/$org/brand/$brand/personas";
import { Route as KnowledgeRoute } from "@/routes/_authed/app/org/$org/brand/$brand/settings/knowledge";
import { Route as SiteHealthRoute } from "@/routes/_authed/app/org/$org/brand/$brand/site-health";
import { calls, setMockTrust } from "./_mocks/server-trust";
import { setMockBrand } from "./_mocks/use-brands";

const pageOf = (route: unknown) => (route as { options: { component: ComponentType } }).options.component;
const PAGES = {
	siteHealth: pageOf(SiteHealthRoute),
	factCheck: pageOf(FactCheckRoute),
	personas: pageOf(PersonasRoute),
	knowledge: pageOf(KnowledgeRoute),
};

function Page({ page }: { page: keyof typeof PAGES }) {
	const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
	const Component = PAGES[page];
	return (
		<QueryClientProvider client={client}>
			<TooltipProvider>
				<div className="min-h-svh bg-background p-6 text-foreground">
					<Component />
				</div>
			</TooltipProvider>
		</QueryClientProvider>
	);
}

const meta = {
	title: "Pages/Trust",
	component: Page,
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		setMockTrust();
		setMockBrand({ id: "acme", name: "Acme", website: "https://acme.example" });
	},
} satisfies Meta<typeof Page>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SiteHealthNotChecked: Story = {
	args: { page: "siteHealth" },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "Check My Site" }));
		await waitFor(() => expect(calls.map((call) => call.name)).toEqual(["checkSite"]));
	},
};

export const SiteHealthCheckFails: Story = {
	args: { page: "siteHealth" },
	beforeEach: () => setMockTrust({ writeError: "acme.example didn't answer." }),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "Check My Site" }));
		await expect(canvas.findByRole("alert")).resolves.toHaveTextContent("acme.example didn't answer.");
	},
};

export const PasteFacts: Story = {
	args: { page: "knowledge" },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const page = within(canvasElement.ownerDocument.body);
		await userEvent.click(await canvas.findByRole("button", { name: "Paste Several" }));
		await userEvent.type(
			await page.findByRole("textbox", { name: "One Fact per Line" }),
			"Warranty: One year on everything.{Enter}no topic here",
		);
		await expect(page.getByText("1 fact ready to add")).toBeVisible();
		await expect(page.getByText("no topic here", { selector: "li" })).toBeVisible();
		await userEvent.click(page.getByRole("button", { name: "Add 1 Fact" }));
		await waitFor(() => expect(calls).toHaveLength(1));
		await expect(calls[0].data.facts).toEqual([
			{ topic: "Warranty", statement: "One year on everything.", sourceUrl: null },
		]);
	},
};

const finding = {
	factId: "f1",
	topic: "Warranty",
	statement: "Every product has a one-year warranty.",
	sourceUrl: null,
	claim: "warranty lasts six months",
	context: { before: "Acme's ", claim: "warranty lasts six months", after: "." },
	explanation: "The answer says six months. Yours is a year.",
	status: "open" as const,
	promptId: "p1",
	question: "is acme reliable",
};

/** The same claim in two answers is one thing to review, and a decision covers both. */
export const ReviewRepeatedClaim: Story = {
	args: { page: "factCheck" },
	beforeEach: () =>
		setMockTrust({
			check: {
				facts: 3,
				checked: 20,
				remaining: 9,
				lastCheckedAt: "2026-12-20T10:00:00Z",
				findings: [
					{ ...finding, id: "one", model: "chatgpt", answeredAt: "2026-12-19T10:00:00Z" },
					{ ...finding, id: "two", model: "perplexity", answeredAt: "2026-12-18T10:00:00Z" },
				],
			},
		}),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.findByText("It uses about 2 AI calls.", { exact: false })).resolves.toBeVisible();
		await expect(canvas.getAllByRole("heading", { name: "What AI Said" })).toHaveLength(1);
		await userEvent.click(canvas.getByRole("button", { name: /^It's wrong/ }));
		await waitFor(() => expect(calls).toHaveLength(1));
		await expect(calls[0].data).toMatchObject({ findingIds: ["one", "two"], status: "confirmed" });
	},
};

export const CreatePersona: Story = {
	args: { page: "personas" },
	beforeEach: () =>
		setMockTrust({ personas: { personas: [], choices: [{ id: "p1", value: "best budget anvils", tags: [] }] } }),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const page = within(canvasElement.ownerDocument.body);
		await userEvent.click(await canvas.findByRole("button", { name: "New Persona" }));
		await userEvent.type(await page.findByLabelText("Name"), "Student");
		await userEvent.type(page.getByLabelText("Who They Are"), "College student");
		await expect(page.getByRole("button", { name: "Save Persona" })).toBeDisabled();
		await userEvent.click(page.getByRole("combobox"));
		await userEvent.type(await page.findByPlaceholderText("Price, battery life...", { exact: false }), "price{Enter}");
		await userEvent.keyboard("{Escape}");
		await userEvent.click(page.getByRole("checkbox", { name: "best budget anvils" }));
		await userEvent.click(page.getByRole("button", { name: "Write Their Version" }));

		const wording = await page.findByRole("textbox", { name: "best budget anvils" });
		await userEvent.clear(wording);
		await userEvent.type(wording, "cheap anvils for a student");
		await userEvent.click(page.getByRole("button", { name: "Start Tracking 1 Question" }));
		await waitFor(() => expect(calls.at(-1)?.name).toBe("createPersona"));
		await expect(calls.at(-1)?.data.wordings).toEqual([{ sourcePromptId: "p1", value: "cheap anvils for a student" }]);
	},
};
