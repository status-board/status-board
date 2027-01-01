import { z } from "zod";
import type { DataKind } from "./data.ts";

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
	title: z.string().optional(),
	position,
};

/** Names the dataset to draw. The server keeps the connection and its secrets. */
const datasetId = z.string().min(1);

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
		url: z.url({ protocol: /^https?$/ }),
		fit: z.enum(["contain", "cover"]).default("contain"),
	}),
	z.object({
		...base,
		type: z.literal("text"),
		text: z.string(),
		attribution: z.string().optional(),
	}),
	z.object({
		...base,
		type: z.literal("clock"),
		/** Without one, the clock uses the screen's own time zone. */
		timeZone: timeZone.optional(),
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

type Position = z.infer<typeof position>;

export function overlaps(a: Position, b: Position): boolean {
	return (
		a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
	);
}

export const dashboard = z
	.object({
		formatVersion: z.literal(FORMAT_VERSION),
		name: z.string().trim().min(1),
		grid: z.object({
			columns: z.int().min(1).max(24),
			rows: z.int().min(1).max(24),
		}),
		widgets: z.array(widget),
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
