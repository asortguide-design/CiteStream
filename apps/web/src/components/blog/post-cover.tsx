/**
 * A post's cover, drawn from its settings, so nobody has to design a picture for each post.
 * It shows a customer's question and AI's answer; the answer is drawn differently for each topic.
 */
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";
import type { BlogTopic, PostSummary } from "@/lib/blog";

const LOOKS: Record<BlogTopic, { card: string; bubble: string; line: string; answer: (seed: number) => ReactNode }> = {
	basics: {
		card: "bg-rail text-rail-foreground",
		bubble: "bg-rail-accent",
		line: "[--line:var(--rail-accent)]",
		answer: (seed) => <Sentence marked={seed % 3} />,
	},
	measure: {
		card: "bg-marker-soft",
		bubble: "bg-background",
		line: "[--line:oklch(0.88_0.05_102)]",
		answer: (seed) => <Tally named={4 + (seed % 4)} />,
	},
	website: {
		card: "bg-secondary",
		bubble: "bg-background",
		line: "[--line:var(--input)]",
		answer: (seed) => <Page marked={seed % 2} />,
	},
	industries: {
		card: "bg-primary text-primary-foreground",
		bubble: "bg-white/15",
		line: "[--line:oklch(1_0_0/0.28)]",
		answer: (seed) => <Shortlist marked={seed % 3} />,
	},
};

const seedOf = (slug: string) => [...slug].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);

export function PostCover({ post, className }: { post: PostSummary; className?: string }) {
	const look = LOOKS[post.topic];
	return (
		<div
			aria-hidden="true"
			className={cn("@container aspect-[16/9] overflow-hidden rounded-lg select-none", look.card, look.line, className)}
		>
			<div className="flex h-full flex-col justify-between p-[6cqw]">
				<p
					className={cn(
						"max-w-[82%] self-end rounded-[4cqw] rounded-br-[1cqw] px-[4.5cqw] py-[2.6cqw] text-[5.6cqw] leading-tight font-semibold tracking-tight",
						look.bubble,
					)}
				>
					{post.question}
				</p>
				{look.answer(seedOf(post.slug))}
			</div>
		</div>
	);
}

/** A line of answer text. The marked one is you. */
function Line({ width, marked }: { width: string; marked?: boolean }) {
	return <span className={cn("h-[3.4cqw] rounded-[1cqw]", marked ? "bg-marker" : "bg-(--line)")} style={{ width }} />;
}

function Sentence({ marked }: { marked: number }) {
	const rows = [
		["24cqw", "17cqw", "26cqw"],
		["15cqw", "28cqw", "12cqw"],
		["30cqw", "13cqw", "9cqw"],
	];
	return (
		<div className="space-y-[2.4cqw]">
			{rows.map((widths, row) => (
				<div key={widths.join()} className="flex gap-[1.8cqw]">
					{widths.map((width, index) => (
						<Line key={width} width={width} marked={row === marked && index === 1} />
					))}
				</div>
			))}
		</div>
	);
}

/** Scattered, because mentions don't come in a row. */
const TALLY_ORDER = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7];

function Tally({ named }: { named: number }) {
	return (
		<div className="grid w-[62cqw] grid-cols-6 gap-[2cqw]">
			{TALLY_ORDER.map((place) => (
				<span key={place} className={cn("h-[8cqw] rounded-[1.4cqw]", place < named ? "bg-marker" : "bg-(--line)")} />
			))}
		</div>
	);
}

function Page({ marked }: { marked: number }) {
	return (
		<div className="-mb-[7cqw] w-[66cqw] rounded-t-[2.4cqw] bg-background p-[4cqw]">
			<div className="mb-[3.4cqw] flex gap-[1.4cqw]">
				<span className="size-[2.2cqw] rounded-full bg-(--line)" />
				<span className="size-[2.2cqw] rounded-full bg-(--line)" />
				<span className="size-[2.2cqw] rounded-full bg-(--line)" />
			</div>
			<div className="flex flex-col gap-[2.2cqw]">
				<Line width="46cqw" marked={marked === 0} />
				<Line width="54cqw" marked={marked === 1} />
				<Line width="38cqw" />
			</div>
		</div>
	);
}

function Shortlist({ marked }: { marked: number }) {
	return (
		<ol className="space-y-[2.2cqw]">
			{["40cqw", "31cqw", "36cqw"].map((width, index) => (
				<li key={width} className="flex items-center gap-[2.6cqw] font-mono text-[3.6cqw] leading-none">
					{index + 1}
					<Line width={width} marked={index === marked} />
				</li>
			))}
		</ol>
	);
}
