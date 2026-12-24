/** @jsxRuntime automatic */
/** The free AI Check's result as a picture, for link previews and for people to download and post. */
import { OG_WIDTH } from "./render";

const INK = "#10303f";
const MUTED = "#5b6f7a";
const LINE = "#d5dee2";
const MARKER = "#f7e04b";
const SANS = "Geist Sans";
const MONO = "Geist Mono";
const PADDING = 64;

export interface CheckCardSide {
	name: string;
	count: number;
	isBrand: boolean;
}

export interface CheckCardOptions {
	appName: string;
	headline: string;
	/** What was asked about, e.g. "skin clinic, Gurgaon". */
	subject: string;
	sides: CheckCardSide[];
	total: number;
	countLabel: (count: number) => string;
	footer: string;
}

function headlineSize(text: string): number {
	if (text.length <= 38) return 68;
	if (text.length <= 60) return 58;
	return 48;
}

function Side({ side, total, label }: { side: CheckCardSide; total: number; label: string }) {
	return (
		<div style={{ display: "flex", alignItems: "center", height: 76 }}>
			<div style={{ display: "flex", width: 430, paddingRight: 24 }}>
				<div
					style={{
						fontSize: 34,
						fontWeight: 500,
						lineClamp: 1,
						color: INK,
						backgroundColor: side.isBrand ? MARKER : "transparent",
						paddingLeft: side.isBrand ? 12 : 0,
						paddingRight: side.isBrand ? 12 : 0,
						paddingTop: 2,
						paddingBottom: 4,
					}}
				>
					{side.name}
				</div>
			</div>
			<div style={{ display: "flex" }}>
				{Array.from({ length: total }, (_, index) => `box-${index}`).map((box, index) => (
					<div
						key={box}
						style={{
							width: 50,
							height: 50,
							marginRight: 12,
							borderRadius: 8,
							borderWidth: 3,
							borderStyle: "solid",
							borderColor: index < side.count ? INK : LINE,
							backgroundColor: index < side.count ? (side.isBrand ? MARKER : INK) : "#ffffff",
						}}
					/>
				))}
			</div>
			<div style={{ marginLeft: 20, fontSize: 28, color: MUTED }}>{label}</div>
		</div>
	);
}

export function renderCheckCard({ appName, headline, subject, sides, total, countLabel, footer }: CheckCardOptions) {
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				width: OG_WIDTH,
				height: "100%",
				backgroundColor: "#ffffff",
				color: INK,
				fontFamily: SANS,
				padding: PADDING,
			}}
		>
			<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
				<div style={{ fontSize: 30, fontWeight: 500 }}>{appName}</div>
				<div style={{ fontSize: 26, color: MUTED, maxWidth: 720, lineClamp: 1 }}>{subject}</div>
			</div>
			<div
				style={{
					marginTop: 40,
					fontSize: headlineSize(headline),
					fontWeight: 500,
					lineHeight: 1.12,
					letterSpacing: -1.5,
					lineClamp: 3,
				}}
			>
				{headline}
			</div>
			<div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
				{sides.map((side) => (
					<Side key={side.name} side={side} total={total} label={countLabel(side.count)} />
				))}
			</div>
			<div
				style={{
					marginTop: 28,
					paddingTop: 22,
					borderTopWidth: 2,
					borderTopStyle: "solid",
					borderTopColor: LINE,
					fontFamily: MONO,
					fontSize: 24,
					color: INK,
				}}
			>
				{footer}
			</div>
		</div>
	);
}
