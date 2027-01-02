import type { Dashboard, Position } from "@status-board/schema";
import { gridArea, screenUnit, widgetRect } from "@status-board/widgets";
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { place } from "./edit";
import { WIDGETS } from "./names";

type Props = {
	board: Dashboard;
	width: number;
	height: number;
	selected: string | null;
	/** Widgets that can't be published yet. */
	unfinished: Set<string>;
	onSelect: (id: string | null) => void;
	onChange: (board: Dashboard, group: string) => void;
	onRemove: (id: string) => void;
};

type Drag = {
	id: string;
	resize: boolean;
	startX: number;
	startY: number;
	from: Position;
	/** The board before the drag. Widgets that made way for it can go back. */
	board: Dashboard;
	moved: boolean;
	/** Each drag is one step to undo. */
	group: string;
};

const ARROWS: Record<string, [x: number, y: number]> = {
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
	ArrowUp: [0, -1],
	ArrowDown: [0, 1],
};

/** The handles on top of the dashboard. The dashboard itself is drawn below. */
export function Canvas(props: Props) {
	const { board, width, height, selected, onSelect, onChange } = props;
	const drag = useRef<Drag>(undefined);
	const [dragging, setDragging] = useState(false);
	/** Key presses in a row, which also start from the same board. */
	const keys = useRef<{ id: string; from: Dashboard; to: Dashboard }>(
		undefined,
	);

	const u = screenUnit(width, height);
	const area = gridArea(width, height, board);
	const rectOf = (p: Position) => {
		const r = widgetRect(p, board.grid, area, u);
		return {
			left: area.x + r.x,
			top: area.y + r.y,
			width: r.width,
			height: r.height,
		};
	};
	const cells = Array.from(
		{ length: board.grid.columns * board.grid.rows },
		(_, i) => ({
			x: i % board.grid.columns,
			y: Math.floor(i / board.grid.columns),
			w: 1,
			h: 1,
		}),
	);

	function start(event: PointerEvent, id: string, resize: boolean) {
		if (event.button !== 0) return;
		const widget = board.widgets.find((w) => w.id === id);
		if (!widget) return;
		event.stopPropagation();
		event.currentTarget.setPointerCapture(event.pointerId);
		onSelect(id);
		drag.current = {
			id,
			resize,
			startX: event.clientX,
			startY: event.clientY,
			from: widget.position,
			board,
			moved: false,
			group: `drag ${event.timeStamp}`,
		};
	}

	function move(event: PointerEvent) {
		const d = drag.current;
		if (!d) return;
		const dx = event.clientX - d.startX;
		const dy = event.clientY - d.startY;
		// A shaky click isn't a drag.
		if (!d.moved && Math.hypot(dx, dy) < 5) return;
		d.moved = true;
		setDragging(true);
		const step = widgetRect({ x: 1, y: 1, w: 1, h: 1 }, board.grid, area, u);
		const x = Math.round(dx / step.x);
		const y = Math.round(dy / step.y);
		const { from } = d;
		const wanted = d.resize
			? {
					...from,
					w: Math.max(1, Math.min(from.w + x, board.grid.columns - from.x)),
					h: Math.max(1, Math.min(from.h + y, board.grid.rows - from.y)),
				}
			: { ...from, x: from.x + x, y: from.y + y };
		const placed = place(d.board, d.id, wanted);
		if (placed) onChange(placed, d.group);
	}

	function end() {
		drag.current = undefined;
		setDragging(false);
	}

	function press(event: KeyboardEvent, id: string, position: Position) {
		if (event.key === "Delete" || event.key === "Backspace") {
			event.preventDefault();
			props.onRemove(id);
			return;
		}
		const arrow = ARROWS[event.key];
		if (!arrow || event.ctrlKey || event.metaKey || event.altKey) return;
		event.preventDefault();
		const [x, y] = arrow;
		const { grid } = board;
		const wanted = event.shiftKey
			? {
					...position,
					w: Math.max(1, Math.min(position.w + x, grid.columns - position.x)),
					h: Math.max(1, Math.min(position.h + y, grid.rows - position.y)),
				}
			: { ...position, x: position.x + x, y: position.y + y };
		const before = keys.current;
		const from = before?.id === id && before.to === board ? before.from : board;
		const placed = place(from, id, wanted);
		if (!placed) return;
		keys.current = { id, from, to: placed };
		onChange(placed, `keys ${id}`);
	}

	return (
		<div className="absolute inset-0">
			{/* Clicking beside the widgets goes back to the dashboard's settings. */}
			<button
				type="button"
				aria-label="Dashboard settings"
				tabIndex={-1}
				className="absolute inset-0 cursor-default"
				onClick={() => onSelect(null)}
			/>
			{(dragging || board.widgets.length === 0) &&
				cells.map((c) => (
					<div
						key={`${c.x} ${c.y}`}
						className="pointer-events-none absolute border border-[#7f93a6]/60 border-dashed"
						style={rectOf(c)}
					/>
				))}
			{board.widgets.map(({ id, type, title, position }) => {
				const active = id === selected;
				return (
					<div key={id} className="absolute" style={rectOf(position)}>
						<button
							type="button"
							aria-pressed={active}
							aria-label={`${title || WIDGETS[type].name}, column ${position.x + 1}, row ${position.y + 1}, ${position.w} by ${position.h}`}
							aria-describedby="canvas-help"
							onPointerDown={(e) => start(e, id, false)}
							onPointerMove={move}
							onPointerUp={end}
							onPointerCancel={end}
							onClick={() => onSelect(id)}
							onKeyDown={(e) => press(e, id, position)}
							className={`absolute inset-0 touch-none outline-offset-1 ${
								active
									? "outline-3 outline-[#4da3ff]"
									: props.unfinished.has(id)
										? "outline-2 outline-[#f0a020] outline-dashed"
										: "hover:outline-2 hover:outline-[#4da3ff]/60"
							} ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
						/>
						{active && (
							<div
								data-testid="resize"
								onPointerDown={(e) => start(e, id, true)}
								onPointerMove={move}
								onPointerUp={end}
								onPointerCancel={end}
								className="absolute -right-2 -bottom-2 size-5 cursor-nwse-resize touch-none rounded-sm border-2 border-white bg-[#1f7ae0]"
							/>
						)}
					</div>
				);
			})}
			<p id="canvas-help" className="sr-only">
				Move with the arrow keys. Hold Shift to resize. Press Delete to remove.
			</p>
		</div>
	);
}
