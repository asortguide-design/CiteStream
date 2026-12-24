import { dateFormatter } from "@/lib/date-formatter";
import { getLocale } from "@/paraglide/runtime";

export const formatDay = (iso: string) => dateFormatter({ day: "numeric", month: "short" }).format(new Date(iso));

export const formatDayAndTime = (iso: string) =>
	dateFormatter({ day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export const formatTime = (iso: string) => dateFormatter({ hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export const formatNumber = (value: number, maximumFractionDigits = 1) =>
	new Intl.NumberFormat(getLocale(), { maximumFractionDigits }).format(value);

export const formatShare = (share: number) =>
	new Intl.NumberFormat(getLocale(), { style: "percent", maximumFractionDigits: 0 }).format(share);

/** With its sign, so a gain and a loss can't be confused without colour. */
export const formatChange = (value: number) =>
	new Intl.NumberFormat(getLocale(), { signDisplay: "exceptZero", maximumFractionDigits: 1 }).format(value);

/** `/warranty`, or the host when the page is on another one. */
export function pagePath(url: string, origin?: string): string {
	try {
		const { host, pathname, search } = new URL(url);
		const path = `${pathname}${search}`;
		return origin && host !== new URL(origin).host ? `${host}${path}` : path;
	} catch {
		return url;
	}
}
