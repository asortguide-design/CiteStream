import { getLocale } from "@/paraglide/runtime";

export const CURRENCIES = [
	"INR",
	"USD",
	"EUR",
	"GBP",
	"AED",
	"SAR",
	"SGD",
	"AUD",
	"CAD",
	"NZD",
	"JPY",
	"CHF",
	"ZAR",
	"BRL",
	"MXN",
	"IDR",
	"MYR",
	"PHP",
	"PKR",
	"BDT",
	"LKR",
	"NPR",
	"SEK",
	"NOK",
	"DKK",
	"PLN",
	"TRY",
	"KRW",
	"NGN",
	"KES",
] as const;
export type Currency = (typeof CURRENCIES)[number];

const EURO_COUNTRIES = "AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" ");

const BY_COUNTRY: Record<string, Currency> = {
	IN: "INR",
	US: "USD",
	GB: "GBP",
	AE: "AED",
	SA: "SAR",
	SG: "SGD",
	AU: "AUD",
	CA: "CAD",
	NZ: "NZD",
	JP: "JPY",
	CH: "CHF",
	ZA: "ZAR",
	BR: "BRL",
	MX: "MXN",
	ID: "IDR",
	MY: "MYR",
	PH: "PHP",
	PK: "PKR",
	BD: "BDT",
	LK: "LKR",
	NP: "NPR",
	SE: "SEK",
	NO: "NOK",
	DK: "DKK",
	PL: "PLN",
	TR: "TRY",
	KR: "KRW",
	NG: "NGN",
	KE: "KES",
	...Object.fromEntries(EURO_COUNTRIES.map((country) => [country, "EUR" as const])),
};

export function currencyForCountry(country: string | null | undefined): Currency {
	return BY_COUNTRY[(country ?? "").toUpperCase()] ?? "USD";
}

/** `whole` drops the cents, for totals where they would only suggest a precision an estimate doesn't have. */
export function formatMoney(value: number, currency: string, opts: { whole?: boolean } = {}): string {
	const whole = opts.whole && (value === 0 || Math.abs(value) >= 1);
	return new Intl.NumberFormat(getLocale() === "en" && currency === "INR" ? "en-IN" : getLocale(), {
		style: "currency",
		currency,
		...(whole ? { maximumFractionDigits: 0 } : {}),
	}).format(value);
}

export function currencyName(currency: string): string {
	return new Intl.DisplayNames([getLocale()], { type: "currency" }).of(currency) ?? currency;
}
