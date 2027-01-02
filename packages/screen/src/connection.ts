import type { ScreenState } from "@status-board/schema";

export type View = {
	/** What to show. Undefined until the first answer. */
	screen: ScreenState | undefined;
	/** When the server last answered, if it has stopped doing so. */
	offlineSince: number | undefined;
};

export type Store = {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
};

/** As much of fetch as the connection needs, since Expo brings its own. */
export type Fetch = (
	url: string,
	init: {
		cache: "no-store";
		signal: AbortSignal;
		headers?: Record<string, string>;
	},
) => Promise<Pick<Response, "status" | "headers" | "json">>;

type Options = {
	store: Store;
	/** The token from the link that opened this screen. */
	linkToken: string;
	fetch: Fetch;
	onChange: (view: View) => void;
	every?: number;
	/**
	 * How often to save again when nothing changed. Without it, the picture's age
	 * after a restart counts from its last change, not from the last answer.
	 */
	saveEvery?: number;
};

export const TOKEN = "status-board-token";
export const LAST = "status-board-last";
/** One lost request is nothing to worry people with. */
const PATIENCE = 30_000;
const TIMEOUT = 15_000;

function newToken(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(32));
	return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Some TV browsers refuse storage. The screen then asks for a code each time. */
function safely(store: Store): Store {
	return {
		getItem(key) {
			try {
				return store.getItem(key);
			} catch {
				return null;
			}
		},
		setItem(key, value) {
			try {
				store.setItem(key, value);
			} catch {}
		},
	};
}

function readLast(store: Store, token: string) {
	try {
		const last = JSON.parse(store.getItem(LAST) ?? "null");
		// A picture from before the screen was given to someone else isn't ours.
		return last?.token === token
			? (last as { screen: ScreenState; at: number })
			: undefined;
	} catch {
		return undefined;
	}
}

/** Asks the server what to show, again and again. Returns a function that stops it. */
export function connect(options: Options): () => void {
	const { onChange, every = 5000, saveEvery = Infinity } = options;
	const store = safely(options.store);
	const token = options.linkToken || store.getItem(TOKEN) || newToken();
	store.setItem(TOKEN, token);

	const last = readLast(store, token);
	let screen: ScreenState | undefined =
		last?.screen.state === "showing" ? last.screen : undefined;
	let answeredAt = last?.at ?? Date.now();
	let savedAt = answeredAt;
	let etag = "";
	let offline = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let stopped = false;
	let asking: AbortController | undefined;

	const show = () =>
		onChange({ screen, offlineSince: offline ? answeredAt : undefined });

	async function ask() {
		const abort = new AbortController();
		asking = abort;
		const limit = setTimeout(() => abort.abort(), TIMEOUT);
		try {
			const response = await options.fetch("/api/screen", {
				cache: "no-store",
				signal: abort.signal,
				headers: {
					authorization: `Bearer ${token}`,
					...(etag && { "if-none-match": etag }),
				},
			});
			if (response.status === 200) {
				const answer = (await response.json()) as ScreenState;
				if (stopped) return;
				screen = answer;
				etag = response.headers.get("etag") ?? "";
			} else if (response.status !== 304) {
				throw new Error(`Status ${response.status}`);
			}
			if (stopped) return;
			const wasOffline = offline;
			const changed = response.status === 200;
			offline = false;
			answeredAt = Date.now();
			if (changed || answeredAt - savedAt >= saveEvery) {
				savedAt = answeredAt;
				store.setItem(LAST, JSON.stringify({ token, screen, at: answeredAt }));
			}
			if (changed || wasOffline) show();
		} catch {
			// Without a network, a TV's clock can also be behind the last answer.
			const silence = Math.abs(Date.now() - answeredAt);
			if (!stopped && !offline && silence > PATIENCE) {
				offline = true;
				show();
			}
		} finally {
			clearTimeout(limit);
		}
	}

	async function loop() {
		await ask();
		if (!stopped) timer = setTimeout(loop, every);
	}

	if (screen) show();
	loop();
	return () => {
		stopped = true;
		asking?.abort();
		clearTimeout(timer);
	};
}
