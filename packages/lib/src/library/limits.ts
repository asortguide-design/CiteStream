/** About 300 pages. */
export const MAX_DOCUMENT_CHARS = 600_000;
export const MAX_DOCUMENTS = 500;

/** waiting: the worker hasn't started it. */
export type DocumentStatus = "waiting" | "reading" | "ready" | "failed";
export type DocumentFailure = "unreachable" | "empty" | "model" | "stopped";
