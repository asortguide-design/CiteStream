/** @jsxRuntime automatic */
/** A city leaderboard as a picture: the most named businesses with a bar each. */
import { OG_WIDTH } from "./render";

const INK = "#10303f";
const MUTED = "#5b6f7a";
const LINE = "#d5dee2";
const MARKER = "#f7e04b";
const TRACK = 420;
const MOST_SHOWN = 4;

export interface BoardCardOptions {
	appName: string;
	headline: string;
	rows: { name: string; count: number }[];
	total: number;
	countLabel: (count: number) => string;
	footer: string;
}

export function renderBoardCard({ appName, headline, rows, total, countLabel, footer }: BoardCardOptions) {
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				width: OG_WIDTH,
				height: "100%",
				backgroundColor: "#ffffff",
				color: INK,
				fontFamily: "Geist Sans",
				padding: 60,
			}}
		>
			<div style={{ fontSize: 28, fontWeight: 500 }}>{appName}</div>
			<div
				style={{
					marginTop: 24,
					fontSize: headline.length <= 60 ? 52 : 44,
					fontWeight: 500,
					lineHeight: 1.12,
					letterSpacing: -1.2,
					lineClamp: 2,
				}}
			>
				{headline}
			</div>
			<div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
				{rows.slice(0, MOST_SHOWN).map((row) => (
					<div key={row.name} style={{ display: "flex", alignItems: "center", height: 60 }}>
						<div style={{ display: "flex", width: 470, paddingRight: 28 }}>
							<div style={{ fontSize: 30, fontWeight: 500, lineClamp: 1 }}>{row.name}</div>
						</div>
						<div style={{ display: "flex", width: TRACK, height: 22, borderRadius: 6, backgroundColor: LINE }}>
							<div
								style={{
									width: Math.round((TRACK * row.count) / total),
									height: 22,
									borderRadius: 6,
									backgroundColor: MARKER,
								}}
							/>
						</div>
						<div style={{ marginLeft: 24, fontSize: 26, color: MUTED }}>{countLabel(row.count)}</div>
					</div>
				))}
			</div>
			<div
				style={{
					marginTop: 20,
					paddingTop: 20,
					borderTopWidth: 2,
					borderTopStyle: "solid",
					borderTopColor: LINE,
					fontFamily: "Geist Mono",
					fontSize: 22,
				}}
			>
				{footer}
			</div>
		</div>
	);
}
