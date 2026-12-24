import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { ReportView } from "@/components/prove/report-view";
import type { ReportSnapshot } from "@/lib/report-snapshot";

const REPORT: ReportSnapshot = {
	version: 1,
	brand: "Northpeak",
	title: "How AI Talks About Northpeak",
	note: "The size guide went live in week two.",
	from: "2026-03-01",
	to: "2026-03-30",
	made: "2026-03-31",
	headline: {
		runs: 1200,
		mentions: 540,
		questions: 12,
		previous: { from: "2026-01-30", to: "2026-02-28", runs: 1100, mentions: 440 },
	},
	trend: [
		{ from: "2026-03-01", to: "2026-03-10", runs: 400, rate: 0.41 },
		{ from: "2026-03-11", to: "2026-03-20", runs: 400, rate: 0.45 },
		{ from: "2026-03-21", to: "2026-03-30", runs: 400, rate: 0.49 },
	],
	rivals: [
		{ name: "Strideline", isBrand: false, rate: 0.52 },
		{ name: "Northpeak", isBrand: true, rate: 0.45 },
	],
	assistants: [
		{ name: "ChatGPT", runs: 700, rate: 0.5, previous: 0.42 },
		{ name: "Perplexity", runs: 500, rate: 0.38, previous: null },
	],
	questions: null,
	sources: [
		{ domain: "shoelab.example", owner: "other", citations: 220, share: 0.31 },
		{ domain: "northpeak.example", owner: "brand", citations: 60, share: 0.08 },
	],
	actions: [
		{
			title: "Publish the wide-fit size guide",
			finished: "2026-03-12",
			before: { rate: 0.3, runs: 90 },
			after: { rate: 0.41, runs: 80 },
		},
	],
	value: null,
};

const meta = {
	title: "Prove / Shared report",
	component: ReportView,
	args: { report: REPORT, madeWith: "CiteStream", className: "mx-auto max-w-3xl p-8" },
} satisfies Meta<typeof ReportView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Full: Story = {
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.getByRole("heading", { level: 1, name: REPORT.title })).toBeVisible();
		// A section left out leaves no trace of itself.
		await expect(canvas.queryByText("What It May Be Worth")).toBeNull();
	},
};

/** A new brand, before anything has been asked. */
export const NothingMeasured: Story = {
	args: {
		report: {
			...REPORT,
			note: "",
			headline: { runs: 0, mentions: 0, questions: 0, previous: null },
			trend: null,
			rivals: null,
			assistants: null,
			sources: null,
			actions: null,
		},
	},
};
