import { getModelMeta } from "@workspace/config/models";
import type { PublicBoard } from "@workspace/lib/city-boards/store";
import { m } from "@/paraglide/messages";

type Subject = Pick<PublicBoard, "city" | "category">;

/** "Skin clinics in Gurgaon" */
export function boardName({ city, category }: Subject): string {
	return m.board_name({ category: category.charAt(0).toUpperCase() + category.slice(1), city });
}

export const boardHeadline = ({ city, category, result }: Subject & Pick<PublicBoard, "result">): string =>
	m.board_title({ category, city, assistant: getModelMeta(result.model).label });
