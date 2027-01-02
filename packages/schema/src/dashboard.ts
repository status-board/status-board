import { z } from "zod";
import type { DataKind } from "./data.ts";
import { theme } from "./theme.ts";

/** Raise this only for changes that older screens can't display. */
export const FORMAT_VERSION = 1;

const position = z.object({
	x: z.int().min(0),
	y: z.int().min(0),
	w: z.int().min(1),
	h: z.int().min(1),
});

const base = {
	id: z.string().min(1),
	title: z.string().max(120).optional(),
	position,
};

/**
 * Names the dataset to draw. The server keeps the connection and its secrets.
 * A draft can leave it out, see `publishProblems`.
 */
const datasetId = z.string().min(1).optional();

const timeZone = z.string().refine(
	(tz) => {
		try {
			new Intl.DateTimeFormat("en", { timeZone: tz });
			return true;
		} catch {
			return false;
		}
	},
	{ message: "Unknown time zone" },
);

export const widget = z.discriminatedUnion("type", [
	z.object({ ...base, type: z.literal("number"), datasetId }),
	z.object({
		...base,
		type: z.literal("chart"),
		datasetId,
		style: z.enum(["line", "bar"]).default("line"),
	}),
	z.object({ ...base, type: z.literal("table"), datasetId }),
	z.object({ ...base, type: z.literal("status"), datasetId }),
	z.object({ ...base, type: z.literal("calendar"), datasetId }),
	z.object({
		...base,
		type: z.literal("image"),
		url: z
			.url({
				protocol: /^https?$/,
				message: "Enter an address that starts with http:// or https://",
			})
			.optional(),
		fit: z.enum(["contain", "cover"]).default("contain"),
	}),
	z.object({
		...base,
		type: z.literal("text"),
		text: z.string().max(2000),
		attribution: z.string().optional(),
	}),
	z.object({
		...base,
		type: z.literal("clock"),
		/** Without one, the clock uses the screen's own time zone. */
		timeZone: timeZone.optional(),
		hours: z.enum(["12", "24"]).default("24"),
		showDate: z.boolean().default(true),
	}),
]);

export type Widget = z.infer<typeof widget>;
export type WidgetType = Widget["type"];

/** The data each widget accepts. Null means it needs no dataset. */
export const DATA_KIND: Record<WidgetType, DataKind | null> = {
	number: "number",
	chart: "series",
	table: "table",
	status: "status",
	calendar: "events",
	image: null,
	text: null,
	clock: null,
};

export const datasetOf = (widget: Widget): string | undefined =>
	"datasetId" in widget ? widget.datasetId : undefined;

export type Position = z.infer<typeof position>;

export function overlaps(a: Position, b: Position): boolean {
	return (
		a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
	);
}

export const dashboard = z
	.object({
		formatVersion: z.literal(FORMAT_VERSION),
		name: z.string().trim().min(1, "Give the dashboard a name").max(80),
		/** Whether the name is written across the top of the screen. */
		showName: z.boolean().default(true),
		theme: theme.prefault({}),
		grid: z.object({
			columns: z.int().min(1).max(24),
			rows: z.int().min(1).max(24),
		}),
		widgets: z.array(widget).max(60),
	})
	.superRefine(({ grid, widgets }, ctx) => {
		widgets.forEach((current, i) => {
			const { x, y, w, h } = current.position;
			if (x + w > grid.columns || y + h > grid.rows) {
				ctx.addIssue({
					code: "custom",
					message: "Widget is outside the grid",
					path: ["widgets", i, "position"],
				});
			}
			for (const earlier of widgets.slice(0, i)) {
				if (earlier.id === current.id) {
					ctx.addIssue({
						code: "custom",
						message: `Another widget already has the id "${current.id}"`,
						path: ["widgets", i, "id"],
					});
				}
				if (overlaps(earlier.position, current.position)) {
					ctx.addIssue({
						code: "custom",
						message: `Widget overlaps "${earlier.id}"`,
						path: ["widgets", i, "position"],
					});
				}
			}
		});
	});

export type Dashboard = z.infer<typeof dashboard>;

/** What's still missing before a dashboard can go on a screen. */
export function publishProblems({
	widgets,
}: Dashboard): { widgetId: string; message: string }[] {
	return widgets.flatMap((w) => {
		const message =
			DATA_KIND[w.type] && !datasetOf(w)
				? "Choose the data for this widget"
				: w.type === "image" && !w.url
					? "Add the address of the image"
					: w.type === "text" && !w.text.trim()
						? "Write some text"
						: undefined;
		return message ? [{ widgetId: w.id, message }] : [];
	});
}

/** The first place a widget of this size fits, reading left to right. */
export function freePosition(
	{ grid, widgets }: Pick<Dashboard, "grid" | "widgets">,
	w: number,
	h: number,
): Position | undefined {
	for (let y = 0; y + h <= grid.rows; y++) {
		for (let x = 0; x + w <= grid.columns; x++) {
			const spot = { x, y, w, h };
			if (!widgets.some((other) => overlaps(other.position, spot))) return spot;
		}
	}
	return undefined;
}
