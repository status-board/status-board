import { LAST, TOKEN } from "@status-board/screen/connection";
import { expect, it } from "vitest";
import { createMemory } from "./memory.ts";

const SERVER = "http://192.168.1.20:3000";

function slot() {
	const it = {
		text: null as string | null,
		read: () => it.text,
		write: (text: string) => {
			it.text = text;
		},
	};
	return it;
}

/** Each start of the app reads the same two places again. */
function tv() {
	const secret = slot();
	const picture = slot();
	let tokens = 0;
	const newToken = () => `token-${++tokens}`;
	return {
		secret,
		picture,
		start: () => createMemory({ secret, picture, newToken }),
	};
}

const last = (token: string) =>
	JSON.stringify({ token, screen: { state: "showing" }, at: 5 });

it("keeps the server, the token and the picture after a restart", () => {
	const { start, picture } = tv();
	const first = start();
	expect(first.server()).toBeUndefined();
	expect(first.store.getItem(TOKEN)).toBeNull();
	first.choose(SERVER);
	first.store.setItem(LAST, last("token-1"));
	// The token is a password, and the picture is in an ordinary file.
	expect(picture.text).not.toContain("token");

	const second = start();
	expect(second.server()).toBe(SERVER);
	expect(second.store.getItem(TOKEN)).toBe("token-1");
	expect(JSON.parse(second.store.getItem(LAST) ?? "")).toEqual(
		JSON.parse(last("token-1")),
	);
});

it("gives each server and each pairing a token of its own", () => {
	const { start } = tv();
	const memory = start();
	memory.choose(SERVER);
	memory.store.setItem(LAST, last("token-1"));
	memory.choose(SERVER);
	expect(memory.store.getItem(TOKEN)).toBe("token-2");
	expect(memory.store.getItem(LAST)).toBeNull();
	// An answer to the old token that comes too late.
	memory.store.setItem(LAST, last("token-1"));
	expect(start().store.getItem(LAST)).toBeNull();
});

it("asks again when the token is gone, even if the picture is still there", () => {
	const { start, secret } = tv();
	const first = start();
	first.choose(SERVER);
	first.store.setItem(LAST, last("token-1"));
	for (const lost of [null, "", "{", "null", `{"server":"${SERVER}"}`]) {
		secret.text = lost;
		const memory = start();
		expect(memory.server()).toBeUndefined();
		expect(memory.store.getItem(LAST)).toBeNull();
	}
});

it("works until the next restart when nothing can be saved", () => {
	const refuse = () => {
		throw new Error("Keystore");
	};
	const broken = { read: refuse, write: refuse };
	const memory = createMemory({
		secret: broken,
		picture: broken,
		newToken: () => "token",
	});
	memory.choose(SERVER);
	memory.store.setItem(LAST, last("token"));
	expect(memory.server()).toBe(SERVER);
	expect(memory.store.getItem(TOKEN)).toBe("token");
	expect(memory.store.getItem(LAST)).toBeNull();
});
