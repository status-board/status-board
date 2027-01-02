import { isIPv4, isIPv6 } from "node:net";

/**
 * The header that says where a request came from. On Fly.io the usual one ends
 * with an address of the app itself, so everyone would seem to be in one place.
 */
export const addressHeader = () =>
	process.env.FLY_APP_NAME ? "fly-client-ip" : "x-forwarded-for";

/**
 * Where a request came from, or null if that isn't clear. Next.js fills in the
 * header from the connection when no proxy did. It can hold a whole chain, and
 * only the last part comes from a proxy of ours: the rest can be made up.
 */
export function clientAddress(headers: Headers): string | null {
	const last = headers.get(addressHeader())?.split(",").at(-1)?.trim() ?? "";
	const v4 = last.replace(/^::ffff:(?=\d+\.)/i, "");
	if (isIPv4(v4)) return v4;
	if (!isIPv6(last)) return null;
	// One connection usually gets a whole /64, so the rest says nothing.
	const [head = "", tail = ""] = last.toLowerCase().split("::");
	const before = head.split(":").filter(Boolean);
	const after = tail.split(":").filter(Boolean);
	const zeros = Array(Math.max(0, 8 - before.length - after.length)).fill("0");
	const groups = last.includes("::") ? [...before, ...zeros, ...after] : before;
	const network = groups.slice(0, 4).map((g) => Number.parseInt(g, 16));
	return `${network.map((n) => n.toString(16)).join(":")}::/64`;
}
