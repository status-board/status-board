import type { Dashboard, Widget } from "@status-board/schema";

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * Widgets are designed on a 1920 x 1080 screen. Android TV reports the same
 * screen as 960 x 540, so every size is multiplied by this.
 */
export function screenUnit(width: number, height: number): number {
	return Math.min(width / 1920, height / 1080);
}

/** Older TVs cut off the edges of the picture, so nothing goes there. */
const MARGIN = { x: 72, y: 48 };
export const HEADER = 88;
const GAP = 24;

export function boardArea(width: number, height: number): Rect {
	const u = screenUnit(width, height);
	return {
		x: MARGIN.x * u,
		y: MARGIN.y * u,
		width: width - 2 * MARGIN.x * u,
		height: height - 2 * MARGIN.y * u,
	};
}

export function widgetRect(
	{ x, y, w, h }: Widget["position"],
	grid: Dashboard["grid"],
	area: { width: number; height: number },
	u: number,
): Rect {
	const gap = GAP * u;
	const column = (area.width - gap * (grid.columns - 1)) / grid.columns;
	const row = (area.height - gap * (grid.rows - 1)) / grid.rows;
	return {
		x: x * (column + gap),
		y: y * (row + gap),
		width: w * column + (w - 1) * gap,
		height: h * row + (h - 1) * gap,
	};
}
