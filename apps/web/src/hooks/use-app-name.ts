import { DEFAULT_APP_NAME } from "@workspace/config/constants";
import { useBranding } from "@/hooks/use-deployment-features";

export function useAppName(): string {
	return useBranding()?.name || DEFAULT_APP_NAME;
}
