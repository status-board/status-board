import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Refreshed } from "./datasets.ts";
import { createRefresher } from "./worker.ts";

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

/** Datasets of which this many are due, each taking this long. */
function due(count: number, time = 0) {
	const refreshNext = vi.fn(async () => {
		if (count === 0) return false;
		count--;
		vi.setSystemTime(Date.now() + time);
		return true;
	});
	return { refreshNext };
}

describe("refreshing between requests", () => {
	it("refreshes everything that is due", async () => {
		const datasets = due(3);
		await createRefresher(datasets)();
		expect(datasets.refreshNext).toHaveBeenCalledTimes(4);
	});

	it("looks once when many requests arrive together, and again later", async () => {
		const datasets = due(0);
		const refresh = createRefresher(datasets, { pause: 2000 });
		await Promise.all([refresh(), refresh(), refresh()]);
		expect(datasets.refreshNext).toHaveBeenCalledTimes(1);
		vi.setSystemTime(Date.now() + 2000);
		await refresh();
		expect(datasets.refreshNext).toHaveBeenCalledTimes(2);
	});

	it("stops in time, and leaves the rest for a later request", async () => {
		const datasets = due(100, 10_000);
		const refresh = createRefresher(datasets, { limit: 30_000 });
		await refresh();
		expect(datasets.refreshNext).toHaveBeenCalledTimes(3);
		await refresh();
		expect(datasets.refreshNext).toHaveBeenCalledTimes(6);
	});

	it("tries again later when the database is away", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const refreshNext = vi
			.fn<() => Promise<boolean>>()
			.mockRejectedValueOnce(new Error("away"))
			.mockResolvedValue(false);
		const refresh = createRefresher({ refreshNext });
		await refresh();
		expect(log).toHaveBeenCalledOnce();
		vi.setSystemTime(Date.now() + 2000);
		await refresh();
		expect(refreshNext).toHaveBeenCalledTimes(2);
	});

	it("counts what worked, and what was late while people were looking", async () => {
		vi.stubEnv("VERCEL", "1");
		const log = vi.spyOn(console, "log").mockImplementation(() => {});
		const minute = 60_000;
		let results: [Refreshed["outcome"], waited: number][] = [];
		const refresh = createRefresher({
			async refreshNext(done) {
				const [next, ...rest] = results;
				if (!next) return false;
				results = rest;
				const began = Date.now();
				done?.({ outcome: next[0], due: began - next[1], began });
				return true;
			},
		});
		const numbers = () => JSON.parse(log.mock.lastCall?.[0]);

		// Nobody looked for a while, so everything has been waiting.
		results = [
			["worked", 600 * minute],
			["failed", 600 * minute],
		];
		await refresh();
		expect(numbers()).toMatchObject({ worked: 1, failed: 1, late: 0 });
		for (let i = 0; i < 5; i++) {
			vi.setSystemTime(Date.now() + minute);
			await refresh();
		}
		expect(log).toHaveBeenCalledOnce();

		results = [
			["worked", 0.5 * minute],
			["broken", 2 * minute],
		];
		vi.setSystemTime(Date.now() + minute);
		await refresh();
		expect(numbers()).toMatchObject({ worked: 1, broken: 1, late: 1 });
		vi.unstubAllEnvs();
	});
});
