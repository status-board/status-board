import type { ScreenState } from "@status-board/schema";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { connect, type View } from "./connection.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const pairing: ScreenState = { state: "pairing", code: "ABC234" };
const showing = (name: string) =>
	({ state: "showing", screen: name }) as unknown as ScreenState;

function memory(initial: Record<string, string> = {}) {
	const values = new Map(Object.entries(initial));
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value),
	};
}

/** A server whose answer can change, or go away. */
function setup({
	store = memory(),
	linkToken = "",
	answer = pairing,
}: {
	store?: ReturnType<typeof memory>;
	linkToken?: string;
	answer?: ScreenState;
} = {}) {
	const views: View[] = [];
	const tokens: (string | null)[] = [];
	const server = { answer: answer as ScreenState | "down", sent: 0 };
	const stop = connect({
		store,
		linkToken,
		onChange: (view) => views.push(view),
		fetch: async (_, init) => {
			if (server.answer === "down") throw new TypeError("Failed to fetch");
			const headers = new Headers(init?.headers);
			tokens.push(headers.get("authorization"));
			const body = JSON.stringify(server.answer);
			const etag = `"${body.length}-${body.slice(-20, -2)}"`;
			if (headers.get("if-none-match") === etag) {
				return new Response(null, { status: 304 });
			}
			server.sent++;
			return new Response(body, { headers: { etag } });
		},
	});
	return { views, tokens, server, stop, store };
}

it("keeps its token, and only redraws when something changed", async () => {
	const first = setup();
	await vi.advanceTimersByTimeAsync(20_000);
	expect(first.views).toEqual([{ screen: pairing }]);
	expect(first.server.sent).toBe(1);
	expect(first.tokens.length).toBeGreaterThan(3);
	first.server.answer = showing("Lobby");
	await vi.advanceTimersByTimeAsync(5000);
	expect(first.views.at(-1)?.screen).toEqual(showing("Lobby"));
	first.stop();

	const second = setup({ store: first.store });
	await vi.advanceTimersByTimeAsync(0);
	expect(second.tokens[0]).toBe(first.tokens[0]);
	second.stop();
});

it("keeps showing the last dashboard without a connection, even after a restart", async () => {
	const first = setup({ answer: showing("Lobby") });
	await vi.advanceTimersByTimeAsync(0);
	first.server.answer = "down";
	await vi.advanceTimersByTimeAsync(20_000);
	expect(first.views).toHaveLength(1);
	await vi.advanceTimersByTimeAsync(20_000);
	expect(first.views.at(-1)).toMatchObject({
		screen: showing("Lobby"),
		offlineSince: expect.any(Number),
	});
	first.server.answer = showing("Lobby");
	await vi.advanceTimersByTimeAsync(5000);
	expect(first.views.at(-1)?.offlineSince).toBeUndefined();
	first.stop();

	const second = setup({ store: first.store });
	expect(second.views).toMatchObject([{ screen: showing("Lobby") }]);
	second.stop();
});

it("doesn't show one screen's dashboard on another", async () => {
	const first = setup({ answer: showing("Lobby") });
	await vi.advanceTimersByTimeAsync(0);
	first.stop();
	const second = setup({
		store: first.store,
		linkToken: "another-token",
	});
	expect(second.views).toEqual([]);
	await vi.advanceTimersByTimeAsync(0);
	expect(second.tokens[0]).toBe("Bearer another-token");
	second.stop();
});

it("works in a browser that refuses storage", async () => {
	const refuse = () => {
		throw new Error("SecurityError");
	};
	const { views, stop } = setup({
		store: { getItem: refuse, setItem: refuse },
	});
	await vi.advanceTimersByTimeAsync(0);
	expect(views).toEqual([{ screen: pairing }]);
	stop();
});
