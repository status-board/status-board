import {
	DATA_KIND,
	type Dashboard,
	freePosition,
	overlaps,
	type Position,
	type Widget,
	type WidgetType,
	widget as widgetFormat,
} from "@status-board/schema";

/** How big a new widget is on the usual 6 by 4 grid. */
const SIZE: Record<WidgetType, [w: number, h: number]> = {
	number: [2, 1],
	chart: [3, 2],
	table: [2, 2],
	status: [2, 2],
	calendar: [2, 2],
	image: [2, 2],
	text: [2, 1],
	clock: [2, 1],
};

const clamp = (value: number, low: number, high: number) =>
	Math.max(low, Math.min(high, value));

/** Keeps a box inside the grid without changing its size more than needed. */
export function fitInGrid(p: Position, grid: Dashboard["grid"]): Position {
	const w = clamp(p.w, 1, grid.columns);
	const h = clamp(p.h, 1, grid.rows);
	return {
		w,
		h,
		x: clamp(p.x, 0, grid.columns - w),
		y: clamp(p.y, 0, grid.rows - h),
	};
}

export function changeWidget(
	board: Dashboard,
	id: string,
	change: Partial<Widget>,
): Dashboard {
	return {
		...board,
		widgets: board.widgets.map((w) =>
			w.id === id ? ({ ...w, ...change } as Widget) : w,
		),
	};
}

const middle = (p: Position) => [p.x + p.w / 2, p.y + p.h / 2] as const;

/** The largest free spot for a widget that has to move, and of those the closest. */
function nextBest(
	from: Position,
	taken: Position[],
	grid: Dashboard["grid"],
): Position | null {
	const [fromX, fromY] = middle(from);
	let best: { at: Position; area: number; distance: number } | null = null;
	for (let w = Math.min(from.w, grid.columns); w > 0; w--) {
		for (let h = Math.min(from.h, grid.rows); h > 0; h--) {
			const area = w * h;
			if (best && area < best.area) break;
			for (let x = 0; x <= grid.columns - w; x++) {
				for (let y = 0; y <= grid.rows - h; y++) {
					const at = { x, y, w, h };
					if (taken.some((t) => overlaps(t, at))) continue;
					const [atX, atY] = middle(at);
					const distance = Math.hypot(atX - fromX, atY - fromY);
					if (
						!best ||
						area > best.area ||
						(area === best.area && distance < best.distance)
					) {
						best = { at, area, distance };
					}
				}
			}
		}
	}
	return best?.at ?? null;
}

/**
 * Moves or resizes a widget. Widgets in the way go somewhere else, smaller if
 * they have to. Null if there's no room for them at all.
 */
export function place(
	board: Dashboard,
	id: string,
	wanted: Position,
): Dashboard | null {
	const current = board.widgets.find((w) => w.id === id);
	if (!current) return null;
	const position = fitInGrid(wanted, board.grid);
	const { x, y, w, h } = current.position;
	if (
		position.x === x &&
		position.y === y &&
		position.w === w &&
		position.h === h
	) {
		return board;
	}
	const inTheWay = (widget: Widget) =>
		widget.id !== id && overlaps(widget.position, position);
	const places = new Map([[id, position]]);
	const taken = [
		position,
		...board.widgets
			.filter((widget) => widget.id !== id && !inTheWay(widget))
			.map((widget) => widget.position),
	];
	const area = (p: Position) => p.w * p.h;
	const moving = board.widgets
		.filter(inTheWay)
		.sort((a, b) => area(b.position) - area(a.position));
	for (const widget of moving) {
		const spot = nextBest(widget.position, taken, board.grid);
		if (!spot) return null;
		places.set(widget.id, spot);
		taken.push(spot);
	}
	return {
		...board,
		widgets: board.widgets.map((widget) => ({
			...widget,
			position: places.get(widget.id) ?? widget.position,
		})),
	};
}

/** Browsers only have `randomUUID` over HTTPS, and many servers go without. */
const newId = () =>
	Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
		byte.toString(16).padStart(2, "0"),
	).join("");

/** Adds a widget where it fits, smaller if it has to be. Null if there's no room. */
export function addWidget(
	board: Dashboard,
	type: WidgetType,
	id: string = newId(),
): Dashboard | null {
	const [width, height] = SIZE[type];
	const sizes = Array.from({ length: width * height }, (_, i) => ({
		w: (i % width) + 1,
		h: Math.floor(i / width) + 1,
	})).sort((a, b) => b.w * b.h - a.w * a.h || b.w - a.w);
	for (const { w, h } of sizes) {
		const position = freePosition(board, w, h);
		if (!position) continue;
		const widget = widgetFormat.parse({
			id,
			type,
			position,
			...(type === "text" && { text: "" }),
		});
		return { ...board, widgets: [...board.widgets, widget] };
	}
	return null;
}

export const removeWidget = (board: Dashboard, id: string): Dashboard => ({
	...board,
	widgets: board.widgets.filter((w) => w.id !== id),
});

/** The smallest grid that still holds every widget. */
export function smallestGrid({ widgets }: Dashboard): Dashboard["grid"] {
	return {
		columns: Math.max(1, ...widgets.map((w) => w.position.x + w.position.w)),
		rows: Math.max(1, ...widgets.map((w) => w.position.y + w.position.h)),
	};
}

export const needsData = (type: WidgetType) => DATA_KIND[type] !== null;
