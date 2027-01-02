import { lookup } from "node:dns";
import { BlockList, isIP, isIPv6, type LookupFunction } from "node:net";
import { Agent, buildConnector, request } from "undici";
import { UserError } from "../errors.ts";

/**
 * People type in the addresses we fetch, so by default we refuse any that lead
 * into the network the server runs in.
 */
const privateV4 = new BlockList();
for (const [address, prefix] of [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 4],
	["240.0.0.0", 4],
] as const) {
	privateV4.addSubnet(address, prefix);
}

/** Only 2000::/3 is public, and parts of it wrap an IPv4 address. */
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const wrappedV6 = new BlockList();
for (const [address, prefix] of [
	["2001::", 32],
	["2001:db8::", 32],
	["2002::", 16],
] as const) {
	wrappedV6.addSubnet(address, prefix, "ipv6");
}

/** Cloud servers hand out their own credentials here. Never useful. */
const metadata = new BlockList();
metadata.addSubnet("169.254.0.0", 16);

export function isPublicAddress(address: string): boolean {
	if (isIPv6(address)) {
		return publicV6.check(address, "ipv6") && !wrappedV6.check(address, "ipv6");
	}
	return isIP(address) === 4 && !privateV4.check(address);
}

const isMetadata = (address: string) =>
	isIPv6(address)
		? metadata.check(address, "ipv6") || /^fe[89ab]/i.test(address)
		: metadata.check(address);

const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT = 15_000;
const MAX_REDIRECTS = 5;

export type Reply = { status: number; text: string; milliseconds: number };

export type Http = (
	url: string,
	options?: { headers?: Record<string, string>; readBody?: boolean },
) => Promise<Reply>;

export function createHttp({
	allowPrivateNetwork,
}: {
	allowPrivateNetwork: boolean;
}): Http & { close(): Promise<void> } {
	const allowed = (address: string) =>
		allowPrivateNetwork ? !isMetadata(address) : isPublicAddress(address);

	// Checking here, and not before the request, means that the address we check
	// is the one we connect to. A name can lead somewhere else every time.
	const safeLookup: LookupFunction = (hostname, options, callback) => {
		lookup(hostname, { ...options, all: true }, (error, addresses) => {
			if (error) return callback(error, "");
			const usable = addresses.filter((a) => allowed(a.address));
			const first = usable[0];
			if (!first) return callback(blocked(), "");
			if (options.all) return callback(null, usable);
			callback(null, first.address, first.family);
		});
	};
	const connect = buildConnector({ timeout: 10_000, lookup: safeLookup });

	const agent = new Agent({
		headersTimeout: TIMEOUT,
		bodyTimeout: TIMEOUT,
		connect(options, callback) {
			// Addresses written as numbers are never looked up.
			const literal = options.hostname.replace(/^\[|\]$/g, "");
			if (isIP(literal) && !allowed(literal)) return callback(blocked(), null);
			connect(options, callback);
		},
	});

	const blocked = () =>
		new UserError(
			allowPrivateNetwork
				? "That address isn't allowed."
				: "That address is on a private network. To use it, turn on STATUS_BOARD_ALLOW_PRIVATE_NETWORK on your own server.",
		);

	const http: Http = async (url, { headers = {}, readBody = true } = {}) => {
		const started = performance.now();
		const signal = AbortSignal.timeout(TIMEOUT);
		let target = new URL(url);
		let sent = headers;
		for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
			if (target.protocol !== "http:" && target.protocol !== "https:") {
				throw new UserError("The address leads to something we can't open.");
			}
			const response = await request(target, {
				dispatcher: agent,
				signal,
				headers: {
					"user-agent": "StatusBoard",
					accept: "*/*",
					...sent,
				},
			}).catch((error) => {
				throw explain(error);
			});
			const { location } = response.headers;
			if (
				response.statusCode >= 300 &&
				response.statusCode < 400 &&
				typeof location === "string"
			) {
				await response.body.dump().catch(() => {});
				const next = new URL(location, target);
				// The secrets are for the site they were entered for.
				if (next.origin !== target.origin) sent = {};
				target = next;
				continue;
			}
			if (!readBody) await response.body.dump().catch(() => {});
			return {
				status: response.statusCode,
				text: readBody ? await readText(response.body) : "",
				milliseconds: Math.round(performance.now() - started),
			};
		}
		throw new UserError("The address redirects too many times.");
	};
	return Object.assign(http, { close: () => agent.close() });
}

async function readText(body: AsyncIterable<Buffer>): Promise<string> {
	const parts: Buffer[] = [];
	let size = 0;
	try {
		for await (const part of body) {
			size += part.length;
			if (size > MAX_BYTES) {
				throw new UserError("The reply is larger than 2 MB.");
			}
			parts.push(part);
		}
	} catch (error) {
		throw explain(error);
	}
	return Buffer.concat(parts).toString("utf8");
}

const REASONS: Record<string, string> = {
	ENOTFOUND: "There is no site at that address.",
	EAI_AGAIN: "We couldn't look up that address. Try again.",
	ECONNREFUSED: "The site refused the connection.",
	ECONNRESET: "The site closed the connection.",
	CERT_HAS_EXPIRED: "The site's security certificate has expired.",
	DEPTH_ZERO_SELF_SIGNED_CERT: "The site's security certificate isn't trusted.",
	ERR_TLS_CERT_ALTNAME_INVALID:
		"The site's security certificate is for another address.",
	UND_ERR_CONNECT_TIMEOUT: "The site took too long to answer.",
	UND_ERR_HEADERS_TIMEOUT: "The site took too long to answer.",
	UND_ERR_BODY_TIMEOUT: "The site took too long to answer.",
};

function explain(error: unknown): UserError {
	if (error instanceof UserError) return error;
	const { name, code } = (error ?? {}) as { name?: string; code?: string };
	if (name === "TimeoutError") {
		return new UserError("The site took too long to answer.");
	}
	return new UserError(
		REASONS[code ?? ""] ?? "We couldn't connect to that address.",
		{ cause: error },
	);
}

export function expectSuccess({ status }: Reply): void {
	if (status >= 200 && status < 300) return;
	throw new UserError(
		status === 401 || status === 403
			? `The site refused access (${status}). Check the headers or token.`
			: status === 404
				? "The site says there is nothing at that address (404)."
				: status === 429
					? "The site says we ask too often (429). Refresh less often."
					: `The site answered with an error (${status}).`,
	);
}
