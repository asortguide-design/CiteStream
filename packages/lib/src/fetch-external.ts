import got from "got";
import { globalHttpAgent, globalHttpsAgent } from "request-filtering-agent";

export interface ExternalResponse {
	status: number;
	headers: Record<string, string | string[] | undefined>;
	body: string;
}

export async function fetchExternal(
	url: string,
	options: {
		headers?: Record<string, string>;
		signal?: AbortSignal;
		maxBytes: number;
		followRedirect?: boolean;
		/** Sent as JSON, which makes the request a POST. */
		json?: unknown;
	},
): Promise<ExternalResponse> {
	const stream = got.stream(url, {
		agent: { http: globalHttpAgent, https: globalHttpsAgent },
		headers: options.headers,
		...(options.json === undefined ? {} : { method: "POST" as const, json: options.json }),
		signal: options.signal,
		retry: { limit: 0 },
		throwHttpErrors: false,
		followRedirect: options.followRedirect ?? true,
	});
	const response: ExternalResponse = { status: 0, headers: {}, body: "" };
	stream.on("response", ({ statusCode, headers }) => Object.assign(response, { status: statusCode, headers }));
	const chunks: Buffer[] = [];
	let size = 0;
	for await (const chunk of stream) {
		chunks.push(chunk);
		size += chunk.length;
		if (size >= options.maxBytes) break;
	}
	response.body = Buffer.concat(chunks).subarray(0, options.maxBytes).toString("utf8");
	return response;
}
