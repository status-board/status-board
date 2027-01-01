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

/** Moves or resizes a widget. Returns the same board if something is in the way. */
export function place(
	board: Dashboard,
	id: string,
	wanted: Position,
): Dashboard {
	const current = board.widgets.find((w) => w.id === id);
	if (!current) return board;
	const position = fitInGrid(wanted, board.grid);
	const { x, y, w, h } = current.position;
	const same =
		position.x === x &&
		position.y === y &&
		position.w === w &&
		position.h === h;
	const blocked = board.widgets.some(
		(w) => w.id !== id && overlaps(w.position, position),
	);
	return same || blocked ? board : changeWidget(board, id, { position });
}

/** Adds a widget where it fits, smaller if it has to be. Null if there's no room. */
export function addWidget(
	board: Dashboard,
	type: WidgetType,
	id: string = crypto.randomUUID(),
): Dashboard | null {
	const [width, height] = SIZE[type];
	for (let h = Math.min(height, board.grid.rows); h >= 1; h--) {
		for (let w = Math.min(width, board.grid.columns); w >= 1; w--) {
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
