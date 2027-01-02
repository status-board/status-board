/** Where the hosted version is. */
export const HOSTED = "https://app.status-board.io";
/** Both stores want this in the app. A TV has no browser, so it is only text. */
export const PRIVACY = "status-board.io/privacy";

/** One part of an IPv4 address. Some systems read 010 as 8, so no leading zeros. */
const BYTE = "(?:0|[1-9]\\d?|1\\d\\d|2[0-4]\\d|25[0-5])";
const IPV4 = new RegExp(`^${BYTE}(?:\\.${BYTE}){3}$`);
const IPV6 = /^\[[0-9a-f:]*:[0-9a-f:]*\]$/;
const NAME = /^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/;

const LOCAL = [
	/^10\./,
	/^192\.168\./,
	/^172\.(?:1[6-9]|2\d|3[01])\./,
	/^169\.254\./,
];
/** fc00::/7 and fe80::/10. */
const LOCAL_IPV6 = /^\[(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):/;
const LOCAL_NAME = /^(?:[a-z0-9_-]+\.)+local$/;

function isHost(host: string): boolean {
	if (IPV4.test(host) || IPV6.test(host)) return true;
	// Systems read names that end in a number, like 10.1 or 0x7f.1, as IPv4 addresses.
	return NAME.test(host) && !/(?:^|\.)(?:\d+|0x[0-9a-f]*)$/.test(host);
}

/** Whether only the local network can have this host, going by how it's written. */
function isLocal(host: string): boolean {
	if (IPV4.test(host)) return LOCAL.some((range) => range.test(host));
	if (IPV6.test(host)) return LOCAL_IPV6.test(host);
	return LOCAL_NAME.test(host);
}

/**
 * Whether the app may ask for this address. Anyone on the way can read and
 * change plain HTTP, so it's only for the local network.
 */
export function isAllowed(url: string): boolean {
	const [, scheme, rest = ""] =
		url.toLowerCase().match(/^(https?):\/\/(.*)$/s) ?? [];
	if (scheme !== "http") return scheme === "https";
	const host = rest.replace(/[/?#].*$/s, "").replace(/:\d+$/, "");
	return isHost(host) && isLocal(host);
}

/** Reads the address of a server as someone typed it, or says what's wrong with it. */
export function readAddress(
	text: string,
): { server: string } | { problem: string } {
	const [, typed, host = "", port] =
		text
			.trim()
			.toLowerCase()
			.match(
				/^(?:(https?):\/\/)?(\[[^\]]*\]|[^/?#:]+)(?::(\d{1,5}))?(?:[/?#].*)?$/,
			) ?? [];
	if (!isHost(host) || Number(port ?? 1) < 1 || Number(port ?? 1) > 65535) {
		return {
			problem: "That isn't an address. It looks like 192.168.1.20:3000.",
		};
	}
	const local = isLocal(host);
	const scheme = typed ?? (local ? "http" : "https");
	if (scheme === "http" && !local) {
		return {
			problem: `${host} isn't an address in your own network, so it has to start with https://.`,
		};
	}
	return { server: `${scheme}://${host}${port ? `:${Number(port)}` : ""}` };
}
