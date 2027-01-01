import { z } from "zod";

/**
 * The data a widget draws. Connectors turn whatever they fetch into one of these
 * shapes, so widgets never need to know where the data came from.
 */
export const numberData = z.object({
	kind: z.literal("number"),
	value: z.number(),
	unit: z.string().optional(),
	/** The value to compare with, such as last week's. */
	previous: z.number().optional(),
});

export const seriesData = z.object({
	kind: z.literal("series"),
	series: z
		.array(
			z.object({
				name: z.string(),
				points: z.array(
					z.object({
						/** A label, or an ISO 8601 time. */
						x: z.string(),
						/** Null leaves a gap in the line. */
						y: z.number().nullable(),
					}),
				),
			}),
		)
		.min(1),
});

export const tableData = z
	.object({
		kind: z.literal("table"),
		columns: z.array(z.string()).min(1),
		rows: z.array(z.array(z.union([z.string(), z.number(), z.null()]))),
	})
	.refine((t) => t.rows.every((row) => row.length === t.columns.length), {
		message: "Every row needs one cell per column",
		path: ["rows"],
	});

export const statusData = z.object({
	kind: z.literal("status"),
	items: z.array(
		z.object({
			name: z.string(),
			state: z.enum(["ok", "warning", "down", "unknown"]),
			detail: z.string().optional(),
		}),
	),
});

export const eventsData = z.object({
	kind: z.literal("events"),
	events: z.array(
		z.object({
			title: z.string(),
			start: z.iso.datetime({ offset: true }),
			end: z.iso.datetime({ offset: true }).optional(),
			allDay: z.boolean().default(false),
		}),
	),
});

export const widgetData = z.discriminatedUnion("kind", [
	numberData,
	seriesData,
	tableData,
	statusData,
	eventsData,
]);

export type WidgetData = z.infer<typeof widgetData>;
export type DataKind = WidgetData["kind"];
