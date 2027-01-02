/** How long the picture stays in one place. */
export const STAY = 60_000;

/** How far the picture moves from its usual place, on a 1920 x 1080 screen. */
const REACH = { x: 12, y: 6 };

/**
 * Where the picture is at this time, in real pixels from its usual place. It
 * goes through every place row by row and then the same way back, always one
 * pixel at a time, so that no place gets more light than another.
 *
 * Whole pixels keep text sharp, and one pixel a minute is too little to notice.
 * `scale` is how many real pixels one pixel of a 1920 x 1080 screen has.
 */
export function driftAt(time: number, scale: number): { x: number; y: number } {
	const reach = {
		x: Math.floor(REACH.x * scale),
		y: Math.floor(REACH.y * scale),
	};
	const columns = 2 * reach.x + 1;
	const last = columns * (2 * reach.y + 1) - 1;
	const step = Math.floor(time / STAY) % Math.max(1, 2 * last);
	const place = step > last ? 2 * last - step : step;
	const row = Math.floor(place / columns);
	const column = place % columns;
	return {
		x: (row % 2 ? columns - 1 - column : column) - reach.x,
		y: row - reach.y,
	};
}
