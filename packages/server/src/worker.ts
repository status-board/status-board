import type { Datasets, Refreshed } from "./datasets.ts";
import { count, report } from "./report.ts";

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
				report("refresh_failed", error);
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

/** With nobody asking for this long, data waits, and that isn't being late. */
const QUIET = 90_000;
/** Data that is due this long while people look at it is late. */
const LATE = 60_000;

/**
 * For servers that only run while they answer requests. Each call refreshes what
 * is due, and calls that follow too soon do nothing.
 */
export function createRefresher(
	datasets: Pick<Datasets, "refreshNext">,
	{ pause = 2000, limit = 30_000 }: RefresherOptions = {},
) {
	let next = 0;
	let asked = 0;
	let askedSince = 0;
	return async () => {
		const started = Date.now();
		if (started - asked > QUIET) askedSince = started;
		asked = started;
		if (started < next) return;
		next = started + pause;
		const numbers = { worked: 0, failed: 0, broken: 0, late: 0 };
		const add = ({ outcome, due, began }: Refreshed) => {
			numbers[outcome]++;
			if (began - Math.max(due, askedSince) > LATE) numbers.late++;
		};
		try {
			while (Date.now() - started < limit && (await datasets.refreshNext(add)));
		} catch (error) {
			report("refresh_failed", error);
		}
		const { worked, failed, broken } = numbers;
		if (worked + failed + broken > 0) {
			count("refreshes", { ...numbers, ms: Date.now() - started });
		}
	};
}
