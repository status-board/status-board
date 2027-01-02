import { createHash } from "node:crypto";
import { clientAddress } from "@/lib/address";
import { core } from "@/lib/core";
import { refreshAfter } from "@/lib/refresh";

const bearer = (request: Request) =>
	request.headers.get("authorization")?.match(/^Bearer ([\w-]{32,128})$/)?.[1];

/** Screens ask this every few seconds. Mostly nothing changed, so they get a 304. */
export async function GET(request: Request) {
	const token = bearer(request);
	if (!token) return new Response("Send the screen's token.", { status: 401 });
	refreshAfter();
	const address = clientAddress(request.headers);
	const body = JSON.stringify(await core().screens.state(token, address));
	const etag = `"${createHash("sha256").update(body).digest("base64url")}"`;
	const headers = { etag, "cache-control": "private, no-cache" };
	if (request.headers.get("if-none-match") === etag) {
		return new Response(null, { status: 304, headers });
	}
	return new Response(body, {
		headers: { ...headers, "content-type": "application/json" },
	});
}
