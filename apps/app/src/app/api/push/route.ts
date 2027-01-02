import { isTooMany, isUserError } from "@status-board/server";
import { core } from "@/lib/core";

const MAX_BYTES = 256 * 1024;

const answer = (status: number, message: string, headers?: HeadersInit) =>
	Response.json({ message }, { status, ...(headers && { headers }) });

async function readBody(request: Request): Promise<string | null> {
	if (!request.body) return "";
	const parts: Uint8Array[] = [];
	let size = 0;
	for await (const part of request.body) {
		size += part.length;
		if (size > MAX_BYTES) return null;
		parts.push(part);
	}
	return Buffer.concat(parts).toString("utf8");
}

export async function POST(request: Request) {
	const token = request.headers
		.get("authorization")
		?.match(/^Bearer (sb_push_[\w-]+)$/)?.[1];
	if (!token) return answer(401, "Send the token as: Authorization: Bearer …");
	const text = await readBody(request);
	if (text === null) return answer(413, "Send at most 256 KB.");
	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return answer(400, "Send JSON.");
	}
	try {
		return (await core().datasets.push(token, body))
			? answer(200, "Saved")
			: answer(401, "That token doesn't work. It may have been replaced.");
	} catch (error) {
		if (isTooMany(error)) {
			return answer(429, error.message, {
				"retry-after": String(error.retryAfter),
			});
		}
		if (isUserError(error)) return answer(422, error.message);
		throw error;
	}
}
