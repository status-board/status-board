import type { Datasets } from "./datasets.ts";

type Options = {
	/** How many datasets to fetch at the same time. */
	lanes?: number;
	/** Milliseconds to wait when nothing is due. */
	idle?: number;
};

/** Keeps datasets up to date until stopped. Any number of these can run at once. */
export function startWorker(
	datasets: Pick<Datasets, "refreshNext">,
	{ lanes = 8, idle = 2000 }: Options = {},
) {
	const stop = new AbortController();
	const pause = () =>
		new Promise<void>((done) => {
			const finish = () => {
				clearTimeout(timer);
				stop.signal.removeEventListener("abort", finish);
				done();
			};
			const timer = setTimeout(finish, idle);
			stop.signal.addEventListener("abort", finish);
		});

	async function lane() {
		while (!stop.signal.aborted) {
			try {
				if (await datasets.refreshNext()) continue;
			} catch (error) {
				// Most likely the database is away. Try again after a pause.
				console.error("Couldn't refresh data", error);
			}
			if (!stop.signal.aborted) await pause();
		}
	}

	const running = Promise.all(Array.from({ length: lanes }, lane));
	return async () => {
		stop.abort();
		await running;
	};
}

type RefresherOptions = {
	/** Milliseconds between looks at what is due. */
	pause?: number;
	/** Milliseconds after which a call takes no more datasets. */
	limit?: number;
};

/**
 * For servers that only run while they answer requests. Each call refreshes what
 * is due, and calls that follow too soon do nothing.
 */
export function createRefresher(
	datasets: Pick<Datasets, "refreshNext">,
	{ pause = 2000, limit = 30_000 }: RefresherOptions = {},
) {
	let next = 0;
	return async () => {
		const started = Date.now();
		if (started < next) return;
		next = started + pause;
		try {
			while (Date.now() - started < limit && (await datasets.refreshNext()));
		} catch (error) {
			console.error("Couldn't refresh data", error);
		}
	};
}
