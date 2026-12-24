export const BRAND_CHECK_QUEUE = "brand-check";

export interface BrandCheckData {
	checkId: string;
}

export const BRAND_CHECK_JOB_OPTIONS = {
	// A retry would pay for every question again.
	retryLimit: 0,
	expireInSeconds: 10 * 60,
} as const;
