import { describe, expect, it } from "vitest";
import { HOSTED, isAllowed, readAddress } from "./address.ts";

const local = [
	"10.0.0.1",
	"10.255.255.255",
	"172.16.0.1",
	"172.31.255.255",
	"192.168.1.20",
	"169.254.10.10",
	"status-board.local",
	"tv.office.local",
	"[fd12:3456:789a::1]",
	"[fc00::1]",
	"[fe80::1]",
	"[febf::1]",
];

const elsewhere = [
	"example.com",
	"8.8.8.8",
	"9.255.255.255",
	"11.0.0.1",
	"172.15.0.1",
	"172.32.0.1",
	"192.169.0.1",
	"100.64.0.1",
	"[2001:db8::1]",
	"[fec0::1]",
	// Short for 00fd and 0fe8.
	"[fd::1]",
	"[fe8::1]",
	// Names that only look local.
	"10.0.0.1.example.com",
	"192.168.1.20.nip.io",
	"status-board.local.example.com",
	"notlocal",
	"local",
	"my-local",
	"10.example.com",
	"fd00.example.com",
];

/** Every system reads these in its own way. */
const unclear = [
	"010.0.0.1",
	"10.1",
	"167772161",
	"0x0a000001",
	"10.0.0.0x1",
	"10.0.0.256",
	"10.0.0.1.",
	"status-board.local.",
	"[::ffff:10.0.0.1]",
	"user@10.0.0.1",
	"10.0.0.1@example.com",
	"10.0.0.1:80@example.com",
	"10.0.0.1\\@example.com",
	"example.com\\.local",
	"example.com%2f.local",
	"10.0.0.1 .example.com",
	"１０.0.0.1",
	"",
];

describe("plain HTTP", () => {
	it.each(local)("is allowed for %s", (host) => {
		expect(isAllowed(`http://${host}/api/screen`)).toBe(true);
		expect(isAllowed(`HTTP://${host.toUpperCase()}:3000`)).toBe(true);
	});

	it.each([...elsewhere, ...unclear])("is refused for %s", (host) => {
		expect(isAllowed(`http://${host}/api/screen`)).toBe(false);
		expect(isAllowed(`http://${host}:3000/`)).toBe(false);
		expect(isAllowed(`http://${host}?.local`)).toBe(false);
		expect(isAllowed(`http://${host}#10.0.0.1`)).toBe(false);
		expect(isAllowed(`http://${host}/\n.local`)).toBe(false);
	});

	it("has no say over HTTPS, and nothing else gets through", () => {
		expect(isAllowed(HOSTED)).toBe(true);
		expect(isAllowed("https://8.8.8.8/")).toBe(true);
		expect(isAllowed("ftp://10.0.0.1/")).toBe(false);
		expect(isAllowed("file:///etc/hosts")).toBe(false);
		expect(isAllowed("//10.0.0.1/")).toBe(false);
		expect(isAllowed("10.0.0.1")).toBe(false);
	});
});

describe("a typed address", () => {
	it.each([
		["192.168.1.20:3000", "http://192.168.1.20:3000"],
		["  192.168.1.20:3000/screen ", "http://192.168.1.20:3000"],
		["http://192.168.1.20", "http://192.168.1.20"],
		["https://192.168.1.20", "https://192.168.1.20"],
		["Status-Board.local:3000", "http://status-board.local:3000"],
		["[fd00::1]:3000", "http://[fd00::1]:3000"],
		["boards.example.com", "https://boards.example.com"],
		["HTTPS://Boards.Example.com/screen#abc", "https://boards.example.com"],
		["nas", "https://nas"],
	])("%s becomes %s", (typed, server) => {
		expect(readAddress(typed)).toEqual({ server });
	});

	it.each(elsewhere)("http://%s needs HTTPS", (host) => {
		expect(readAddress(`http://${host}:3000`)).toEqual({
			problem: expect.stringContaining("https://"),
		});
	});

	it.each([...unclear, "ftp://10.0.0.1", "10.0.0.1:0", "10.0.0.1:70000"])(
		"%s isn't one",
		(typed) => {
			expect(readAddress(typed)).toEqual({
				problem: expect.stringContaining("isn't an address."),
			});
		},
	);

	it("is always one that the app may ask", () => {
		for (const typed of [...local, ...elsewhere]) {
			const read = readAddress(typed);
			expect("server" in read && isAllowed(read.server)).toBe(true);
		}
	});
});
