import { describe, expect, it } from "vitest";
import { driftAt, STAY } from "./drift.ts";

/** Every place in the order the picture visits them, for `steps` minutes. */
const walk = (scale: number, steps: number, from = 0) =>
	Array.from({ length: steps }, (_, i) => driftAt((from + i) * STAY, scale));

describe.each([
	["1920 x 1080", 1, 12, 6],
	["3840 x 2160", 2, 24, 12],
	["1280 x 720", 2 / 3, 8, 4],
	["a small window", 0.1, 1, 0],
	["a tiny window", 0.01, 0, 0],
])("on %s", (_, scale, reachX, reachY) => {
	const places = (2 * reachX + 1) * (2 * reachY + 1);
	const round = Math.max(1, 2 * (places - 1));

	it("stays within its bounds, on whole pixels", () => {
		for (const { x, y } of walk(scale, 2 * round)) {
			expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
			expect(Math.abs(x)).toBeLessThanOrEqual(reachX);
			expect(Math.abs(y)).toBeLessThanOrEqual(reachY);
		}
	});

	it("gets to every place, and spends as long in each", () => {
		const visits = new Map<string, number>();
		for (const { x, y } of walk(scale, places)) {
			visits.set(`${x},${y}`, (visits.get(`${x},${y}`) ?? 0) + 1);
		}
		expect(visits.size).toBe(places);
		expect(new Set(visits.values())).toEqual(new Set([1]));
	});

	it("never moves more than one pixel at once", () => {
		const path = walk(scale, 2 * round + 1);
		path.slice(1).forEach(({ x, y }, i) => {
			const before = path[i] ?? { x: 0, y: 0 };
			expect(Math.abs(x - before.x) + Math.abs(y - before.y)).toBe(
				places > 1 ? 1 : 0,
			);
		});
	});
});

it("carries on where it was after a restart", () => {
	const now = Date.UTC(2027, 0, 2, 12, 30);
	expect(driftAt(now + STAY - 1, 1)).toEqual(driftAt(now, 1));
	expect(driftAt(now + STAY, 1)).not.toEqual(driftAt(now, 1));
});
