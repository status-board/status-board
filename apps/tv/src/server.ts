import type { Fetch } from "@status-board/screen/connection";
import { HOSTED, isAllowed, readAddress } from "./address.ts";

type RawFetch = (
	url: string,
	init: Parameters<Fetch>[1] & { redirect: "manual"; credentials: "omit" },
) => ReturnType<Fetch>;

const PATIENCE = 10_000;

/**
 * A fetch that only talks to this server. Being sent on to another address counts
 * as a wrong answer, because that one could be anywhere and would get the token.
 */
export function only(server: string, fetch: RawFetch): Fetch {
	return async (path, init) => {
		const url = `${server}${path}`;
		if (!isAllowed(url)) throw new Error("Plain HTTP is for local addresses.");
		return fetch(url, { ...init, redirect: "manual", credentials: "omit" });
	};
}

/** Says what is wrong with a server, or nothing if it is Status Board and works. */
export async function problemWith(
	server: string,
	fetch: RawFetch,
): Promise<string | undefined> {
	const abort = new AbortController();
	const limit = setTimeout(() => abort.abort(), PATIENCE);
	try {
		const response = await only(server, fetch)("/api/health", {
			cache: "no-store",
			signal: abort.signal,
		});
		if (response.status >= 300 && response.status < 400) {
			const to = readAddress(response.headers.get("location") ?? "");
			if ("server" in to && to.server !== server) {
				return `${server} sends you on to ${to.server}. Type that address instead.`;
			}
		}
		const body = await response.json().catch(() => undefined);
		if (body?.ok === true) return undefined;
		if (body?.ok === false) {
			return "Status Board is there, but it can't reach its database. Check the server.";
		}
		return `Something answers at ${server}, but it isn't Status Board. Check the address and the port.`;
	} catch {
		if (server === HOSTED) {
			return `Can't reach ${server}. Check this TV's internet connection.`;
		}
		const help = server.startsWith("https:")
			? "With https, the server also needs a certificate that this TV trusts."
			: "This TV has to be on the same network as the server.";
		return `Nothing answers at ${server}. Check the address and the port. ${help}`;
	} finally {
		clearTimeout(limit);
	}
}
