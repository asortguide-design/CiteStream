/** Google Analytics Data API over plain HTTP. */
import { z } from "zod";
import { AI_SOURCE_PATTERN, assistantFromSource, landingPath } from "@/lib/ai-referrers";
import { mergeTrafficRows, parseDay, type TrafficRow } from "@/lib/traffic-csv";
import { accessToken, GOOGLE_TOKEN_URL, GoogleApiError, googleRequest, type ServiceAccount } from "@/server/google-api";

const DATA_URL = "https://analyticsdata.googleapis.com";
const SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
const PAGE_SIZE = 10_000;
const MAX_PAGES = 50;

export interface Ga4Endpoints {
	tokenUrl: string;
	dataUrl: string;
}

const GOOGLE: Ga4Endpoints = { tokenUrl: GOOGLE_TOKEN_URL, dataUrl: DATA_URL };

/** Accepts `123456789` and `properties/123456789`; a `G-` id is a measurement id, which the API can't use. */
export function readPropertyId(raw: string): string | null {
	return /^(?:properties\/)?(\d{4,15})$/.exec(raw.trim())?.[1] ?? null;
}

const reportSchema = z.object({
	rowCount: z.number().int().nonnegative().default(0),
	rows: z
		.array(
			z.object({
				dimensionValues: z.array(z.object({ value: z.string().default("") })).length(3),
				metricValues: z.array(z.object({ value: z.string().default("0") })).length(3),
			}),
		)
		.default([]),
});

type ReportRow = z.infer<typeof reportSchema>["rows"][number];

interface ReportRange {
	from: string;
	to: string;
	currency: string;
}

async function reportPage(
	propertyId: string,
	token: string,
	range: ReportRange,
	page: { limit: number; offset: number },
	endpoints: Ga4Endpoints,
) {
	const body = await googleRequest(`${endpoints.dataUrl}/v1beta/properties/${propertyId}:runReport`, token, {
		dateRanges: [{ startDate: range.from, endDate: range.to }],
		dimensions: [{ name: "date" }, { name: "sessionSource" }, { name: "landingPage" }],
		metrics: [{ name: "sessions" }, { name: "keyEvents" }, { name: "totalRevenue" }],
		dimensionFilter: {
			filter: {
				fieldName: "sessionSource",
				stringFilter: { matchType: "PARTIAL_REGEXP", value: AI_SOURCE_PATTERN, caseSensitive: false },
			},
		},
		// Without a fixed order, pages could repeat some rows and skip others.
		orderBys: ["date", "sessionSource", "landingPage"].map((dimensionName) => ({ dimension: { dimensionName } })),
		currencyCode: range.currency,
		limit: String(page.limit),
		offset: String(page.offset),
	});
	const parsed = reportSchema.safeParse(body);
	if (!parsed.success) throw new GoogleApiError("unknown");
	return parsed.data;
}

const amount = (raw: string) => {
	const value = Number(raw);
	return Number.isFinite(value) && value > 0 ? value : 0;
};

function trafficRow(row: ReportRow): TrafficRow | null {
	const [date, source, page] = row.dimensionValues.map((cell) => cell.value);
	const [sessions, conversions, revenue] = row.metricValues.map((cell) => amount(cell.value));
	const day = parseDay(date);
	const assistant = assistantFromSource(source);
	if (!day || !assistant) return null;
	return { day, assistant, landingPage: landingPath(page), sessions: Math.round(sessions), conversions, revenue };
}

/** Reads one row, which is enough to prove the key, the property and the access all work. */
export async function testGa4(
	account: ServiceAccount,
	propertyId: string,
	range: ReportRange,
	endpoints: Ga4Endpoints = GOOGLE,
): Promise<void> {
	const token = await accessToken(account, SCOPE, endpoints.tokenUrl);
	await reportPage(propertyId, token, range, { limit: 1, offset: 0 }, endpoints);
}

export async function fetchGa4Traffic(
	account: ServiceAccount,
	propertyId: string,
	range: ReportRange,
	endpoints: Ga4Endpoints = GOOGLE,
	pageSize = PAGE_SIZE,
): Promise<TrafficRow[]> {
	const token = await accessToken(account, SCOPE, endpoints.tokenUrl);
	const rows: TrafficRow[] = [];
	for (let page = 0; page < MAX_PAGES; page++) {
		const offset = page * pageSize;
		const report = await reportPage(propertyId, token, range, { limit: pageSize, offset }, endpoints);
		rows.push(...report.rows.map(trafficRow).filter((row): row is TrafficRow => row !== null));
		if (report.rows.length === 0 || offset + report.rows.length >= report.rowCount) return mergeTrafficRows(rows);
	}
	// Saving part of a report would read as a drop in visits.
	throw new GoogleApiError("too_large");
}
