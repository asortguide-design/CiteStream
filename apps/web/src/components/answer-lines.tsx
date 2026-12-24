import type { CSSProperties } from "react";
import { m } from "@/paraglide/messages";

type Point = readonly [x: number, y: number];

/** A smooth line through every point, so the dots sit on it. */
function smoothPath(points: readonly Point[]): string {
	const at = (i: number) => points[Math.min(Math.max(i, 0), points.length - 1)];
	const curves = points.slice(1).map((end, i) => {
		const [before, start, after] = [at(i - 1), at(i), at(i + 2)];
		const control = [
			start[0] + (end[0] - before[0]) / 6,
			start[1] + (end[1] - before[1]) / 6,
			end[0] - (after[0] - start[0]) / 6,
			end[1] - (after[1] - start[1]) / 6,
		].map(Math.round);
		return `C${control.join(" ")} ${end.join(" ")}`;
	});
	return `M${points[0].join(" ")}${curves.join("")}`;
}

interface Label {
	text: () => string;
	/** How far along the line it starts, from 0 to 1. */
	start: number;
}

interface Line {
	points: readonly Point[];
	seconds: number;
	labels: readonly Label[];
}

const OTHERS: readonly Line[] = [
	{
		points: [
			[-80, 250],
			[160, 215],
			[400, 300],
			[600, 405],
			[960, 440],
			[1200, 500],
			[1440, 560],
			[1680, 640],
		],
		seconds: 95,
		labels: [
			{ text: m.asked_on_chatgpt, start: 0.12 },
			{ text: m.rival_slips, start: 0.8 },
		],
	},
	{
		points: [
			[-80, 470],
			[160, 500],
			[400, 440],
			[640, 470],
			[960, 380],
			[1200, 405],
			[1440, 330],
			[1680, 370],
		],
		seconds: 115,
		labels: [
			{ text: m.asked_on_gemini, start: 0.22 },
			{ text: m.source_cited, start: 0.72 },
		],
	},
	{
		points: [
			[-80, 610],
			[160, 580],
			[400, 640],
			[640, 600],
			[960, 660],
			[1200, 690],
			[1440, 735],
			[1680, 715],
		],
		seconds: 130,
		labels: [
			{ text: m.asked_on_perplexity, start: 0.07 },
			{ text: m.draft_ready, start: 0.9 },
		],
	},
];

const BRAND: Line = {
	points: [
		[-80, 790],
		[160, 745],
		[400, 765],
		[640, 640],
		[960, 470],
		[1200, 300],
		[1440, 225],
		[1680, 90],
	],
	seconds: 105,
	labels: [
		{ text: m.your_page_cited, start: 0.26 },
		{ text: m.you_are_named, start: 0.85 },
	],
};

const PILL_HEIGHT = 30;

/** Close enough to center a short label without measuring it in the browser. */
const textWidth = (text: string) =>
	[...text].reduce((width, letter) => width + (/[\sfijlrt'’]/.test(letter) ? 4 : /\p{Lu}/u.test(letter) ? 10 : 8), 0);

function LinePill({
	text,
	start,
	path,
	seconds,
	brand,
}: Omit<Label, "text"> & { text: string; path: string; seconds: number; brand?: boolean }) {
	const width = textWidth(text) + 42;
	const style = {
		offsetPath: `path("${path}")`,
		offsetDistance: `${start * 100}%`,
		animationDuration: `${seconds}s`,
		animationDelay: `${-start * seconds}s`,
	} satisfies CSSProperties;
	return (
		<g className="along-line" style={style}>
			<rect
				x={-width / 2}
				y={-PILL_HEIGHT / 2}
				width={width}
				height={PILL_HEIGHT}
				rx={brand ? 4 : PILL_HEIGHT / 2}
				className={brand ? "fill-marker" : "fill-card stroke-border"}
			/>
			<circle cx={-width / 2 + 16} r={3.5} className={brand ? "fill-marker-foreground" : "fill-primary/60"} />
			<text
				x={-width / 2 + 27}
				dy="0.35em"
				className={brand ? "fill-marker-foreground text-[14px] font-semibold" : "fill-muted-foreground text-[14px]"}
			>
				{text}
			</text>
		</g>
	);
}

/** Decoration for a page with little on it: a chart where the marked line climbs past the others. */
export function AnswerLines() {
	const brandPath = smoothPath(BRAND.points);
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 1600 900"
			preserveAspectRatio="xMidYMid slice"
			className="pointer-events-none absolute inset-0 size-full select-none"
		>
			<defs>
				<pattern id="answer-lines-dots" width="26" height="26" patternUnits="userSpaceOnUse">
					<circle cx="13" cy="13" r="1.1" className="fill-primary/20" />
				</pattern>
			</defs>
			<rect width="1600" height="900" fill="url(#answer-lines-dots)" />
			{OTHERS.map(({ points, seconds, labels }) => {
				const path = smoothPath(points);
				return (
					<g key={path}>
						<path d={path} fill="none" strokeWidth={1.5} className="stroke-primary/35" />
						{points.map(([x, y]) => (
							<circle key={x} cx={x} cy={y} r={3.5} strokeWidth={1.5} className="fill-muted stroke-primary/45" />
						))}
						{labels.map(({ text, start }) => (
							<LinePill key={start} text={text()} start={start} path={path} seconds={seconds} />
						))}
					</g>
				);
			})}
			<path d={brandPath} fill="none" strokeWidth={13} strokeLinecap="round" className="stroke-marker" />
			<path d={brandPath} fill="none" strokeWidth={2} className="stroke-marker-foreground" />
			{BRAND.points.map(([x, y]) => (
				<circle key={x} cx={x} cy={y} r={4.5} className="fill-marker-foreground" />
			))}
			{BRAND.labels.map(({ text, start }) => (
				<LinePill key={start} text={text()} start={start} path={brandPath} seconds={BRAND.seconds} brand />
			))}
		</svg>
	);
}
