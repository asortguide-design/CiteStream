import * as Sentry from "@sentry/node";
import { runCityBoard } from "@workspace/lib/city-boards/run";
import { claimBoard, failBoard, finishBoard, scheduleBoards } from "@workspace/lib/city-boards/store";

export const CITY_BOARDS_QUEUE = { name: "run-city-boards", cron: "* * * * *" } as const;

/** Runs the boards that are waiting, one after another. Each asks about twenty questions. */
export async function runCityBoardsJob(): Promise<void> {
	await scheduleBoards();
	const stopAt = Date.now() + 15 * 60_000;
	while (Date.now() < stopAt) {
		const board = await claimBoard();
		if (!board) return;
		try {
			const { questions, result } = await runCityBoard(board);
			await finishBoard(board.id, questions, result);
			console.log(`[city-boards] ${board.slug}: ${result.businesses.length} businesses in ${result.answers} answers`);
		} catch (error) {
			await failBoard(board.id);
			console.error(`[city-boards] ${board.slug} failed:`, error);
			Sentry.captureException(error);
		}
	}
}
