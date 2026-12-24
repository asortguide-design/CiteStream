import type { Meta, StoryObj } from "@storybook/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@workspace/ui/components/tooltip";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Gaps, LinksTable } from "@/components/search/backlinks-tables";
import { SearchScreen } from "@/components/search/search-screen";
import { SourcesScreen } from "@/components/search/sources-screen";
import { useKeywords } from "@/hooks/use-search-data";
import type { SearchView } from "@/lib/search-data";
import type { KeywordsPage } from "@/server/search-data";
import { calls, setMockSearch } from "./_mocks/server-search-data";
import { setMockBrand } from "./_mocks/use-brands";

const site = { domain: "acme.example", name: "Acme", isBrand: true };
const empty: KeywordsPage = {
	sites: [site],
	site,
	providers: ["search_console"],
	provider: "search_console",
	canCheck: false,
	market: { country: "IN", language: "en" },
	source: null,
	checkedAt: null,
	checks: [],
	data: null,
};

function Screen() {
	const [view, setView] = useState<SearchView>({});
	const query = useKeywords(view);
	return (
		<SearchScreen kind="keywords" query={query} view={view} onView={setView}>
			{() => null}
		</SearchScreen>
	);
}

function Page({ view }: { view: "screen" | "links" | "sources" }) {
	const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
	const link = {
		title: null,
		target: null,
		anchor: "Acme",
		dofollow: true,
		strength: 20,
		firstSeen: "2026-12-01",
		lastSeen: null,
	};
	return (
		<QueryClientProvider client={client}>
			<TooltipProvider>
				<div className="min-h-svh bg-background p-6 text-foreground">
					{view === "screen" && <Screen />}
					{view === "sources" && <SourcesScreen />}
					{view === "links" && (
						<>
							<Gaps gaps={null} />
							<LinksTable
								isBrand={false}
								links={[
									{ ...link, url: "https://one.example/a", domain: "one.example", state: "live" },
									{ ...link, url: "https://two.example/b", domain: "two.example", state: "lost" },
								]}
							/>
						</>
					)}
				</div>
			</TooltipProvider>
		</QueryClientProvider>
	);
}

const meta = {
	title: "Pages/Search",
	component: Page,
	parameters: { layout: "fullscreen" },
	beforeEach: () => {
		setMockSearch({ keywords: empty });
		setMockBrand({ id: "acme", name: "Acme", website: "https://acme.example" });
	},
} satisfies Meta<typeof Page>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ImportsWithoutALogin: Story = {
	args: { view: "screen" },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const page = within(canvasElement.ownerDocument.body);
		await userEvent.click(await canvas.findByRole("button", { name: "Import CSV" }));
		await expect(canvas.queryByRole("button", { name: "Check Now" })).toBeNull();
		const file = new File(["Top queries,Clicks,Impressions,Position\nshoes,3,90,4.2\nboots,0,10,none"], "Queries.csv");
		await userEvent.upload(await page.findByLabelText("CSV file"), file);
		await expect(await page.findByText("1 keyword is ready to import.")).toBeVisible();
		await userEvent.click(page.getByRole("button", { name: "Import" }));
		await waitFor(() => expect(calls).toHaveLength(1));
		await expect(calls[0].data.result).toMatchObject({ kind: "keywords", total: 1, topTen: 1 });
	},
};

export const CheckFails: Story = {
	args: { view: "screen" },
	beforeEach: () =>
		setMockSearch({
			keywords: { ...empty, providers: ["dataforseo"], provider: "dataforseo", canCheck: true },
			checkError: "Your balance has run out.",
		}),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "Check Now" }));
		await expect(canvas.findByRole("alert")).resolves.toHaveTextContent("Your balance has run out.");
	},
};

export const FiltersLinks: Story = {
	args: { view: "links" },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByText(/can't say for sure/)).toBeVisible();
		await userEvent.click(await canvas.findByRole("button", { name: /^Lost/ }));
		await expect(canvas.getByText("two.example")).toBeVisible();
		await expect(canvas.queryByText("one.example")).toBeNull();
	},
};

export const NoSourceOn: Story = {
	args: { view: "screen" },
	beforeEach: () => setMockSearch({ keywords: { ...empty, providers: [], provider: null } }),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByText("Both data sources are off")).toBeVisible();
		await expect(canvas.getByText("Open Data Sources")).toBeVisible();
		await expect(canvas.queryByRole("button", { name: "Import CSV" })).toBeNull();
	},
};

export const TurnsSourcesOnAndOff: Story = {
	args: { view: "sources" },
	beforeEach: () =>
		setMockSearch({
			sources: {
				on: { search_console: true, dataforseo: false },
				console: null,
				canConnect: true,
				hasDataForSeoLogin: false,
			},
		}),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("switch", { name: "DataForSEO" }));
		await expect(await canvas.findByText(/Both are on/)).toBeVisible();
		await userEvent.click(canvas.getByRole("switch", { name: "DataForSEO" }));
		await userEvent.click(canvas.getByRole("switch", { name: "Google Search Console" }));
		await expect(await canvas.findByText(/Turn on Search Console, which is free/)).toBeVisible();
	},
};
