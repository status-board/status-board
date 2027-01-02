import { LAST, type Store, TOKEN } from "@status-board/screen/connection";

/** One text that is still there after a restart. */
export type Slot = { read(): string | null; write(text: string): void };

type Options = {
	/** Somewhere safe, for the token. */
	secret: Slot;
	/** An ordinary file, for the last picture. */
	picture: Slot;
	newToken: () => string;
};

type Chosen = { server: string; token: string };

function parse<T>(text: string | null): T | undefined {
	try {
		return JSON.parse(text ?? "") || undefined;
	} catch {
		return undefined;
	}
}

/** TVs can refuse or lose what an app saves. The screen is then paired again. */
function safely(slot: Slot): Slot {
	return {
		read() {
			try {
				return slot.read();
			} catch {
				return null;
			}
		},
		write(text) {
			try {
				slot.write(text);
			} catch {}
		},
	};
}

/** What the app remembers: its server, its token and the last picture. */
export function createMemory(options: Options) {
	const secret = safely(options.secret);
	const picture = safely(options.picture);
	const saved = parse<Chosen>(secret.read());
	let chosen = saved?.server && saved.token ? saved : undefined;

	/** Also starts over on the same server, which only knows a screen by its token. */
	function choose(server: string) {
		picture.write("");
		// A new token each time, so that no server gets to see another one's.
		chosen = { server, token: options.newToken() };
		secret.write(JSON.stringify(chosen));
	}

	const store: Store = {
		getItem(key) {
			if (!chosen) return null;
			if (key === TOKEN) return chosen.token;
			const last = key === LAST && parse<object>(picture.read());
			return last ? JSON.stringify({ ...last, token: chosen.token }) : null;
		},
		setItem(key, value) {
			if (key !== LAST) return;
			// The token is a password, so it stays out of the file.
			const { token, ...last } = JSON.parse(value);
			if (token === chosen?.token) picture.write(JSON.stringify(last));
		},
	};

	return { server: () => chosen?.server, choose, store };
}
