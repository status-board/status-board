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
