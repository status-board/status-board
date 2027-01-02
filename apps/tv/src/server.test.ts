import { expect, it, vi } from "vitest";
import { HOSTED } from "./address.ts";
import { only, problemWith } from "./server.ts";

const SERVER = "http://192.168.1.20:3000";
const check = (answer: () => Response, server = SERVER) =>
	problemWith(server, async () => answer());

it("accepts a server that works", async () => {
	const fetch = vi.fn(async () => Response.json({ ok: true }));
	expect(await problemWith(SERVER, fetch)).toBeUndefined();
	expect(fetch).toHaveBeenCalledWith(
		`${SERVER}/api/health`,
		expect.objectContaining({ redirect: "manual" }),
	);
});

it("says what is wrong with one that doesn't", async () => {
	const down = () => {
		throw new TypeError("Network request failed");
	};
	expect(await check(down)).toContain("same network");
	expect(await check(down, "https://example.com")).toContain("certificate");
	expect(await check(down, HOSTED)).toContain("internet connection");
	expect(
		await check(() => Response.json({ ok: false }, { status: 503 })),
	).toContain("database");
	for (const other of ["<html>", "null", '"ok"', '{"ok":"yes"}']) {
		expect(await check(() => new Response(other))).toContain(
			"isn't Status Board",
		);
	}
});

it("names the address that a server sends you on to, and doesn't follow", async () => {
	const to = (location: string) =>
		check(() => new Response(null, { status: 308, headers: { location } }));
	expect(await to("https://boards.example.com/api/health")).toContain(
		"to https://boards.example.com. Type that",
	);
	expect(await to("/elsewhere")).toContain("isn't Status Board");
	expect(await to("http://example.com/")).toContain("isn't Status Board");
});

it("gives up on a server that stays silent", async () => {
	vi.useFakeTimers();
	const found = problemWith(
		SERVER,
		(_, init) =>
			new Promise((_, reject) =>
				init.signal.addEventListener("abort", () => reject(new Error())),
			),
	);
	await vi.advanceTimersByTimeAsync(10_000);
	expect(await found).toContain("Nothing answers");
	vi.useRealTimers();
});

it("never sends a token over plain HTTP outside the local network", async () => {
	const fetch = vi.fn(async () => Response.json({}));
	const init = {
		cache: "no-store",
		signal: new AbortController().signal,
		headers: { authorization: "Bearer secret" },
	} as const;
	for (const server of ["http://example.com", "http://10.0.0.1.example.com"]) {
		await expect(only(server, fetch)("/api/screen", init)).rejects.toThrow();
	}
	// The path can't turn a local address into another one.
	await expect(only(SERVER, fetch)("@example.com", init)).rejects.toThrow();
	expect(fetch).not.toHaveBeenCalled();
	await only(SERVER, fetch)("/api/screen", init);
	expect(fetch).toHaveBeenCalledOnce();
});
