import type { DataKind, WidgetType } from "@status-board/schema";

export const WIDGETS: Record<WidgetType, { name: string; adds: string }> = {
	number: { name: "Number", adds: "One big figure" },
	chart: { name: "Chart", adds: "Lines or bars" },
	table: { name: "Table", adds: "Rows and columns" },
	status: { name: "Status", adds: "What's up and what's down" },
	calendar: { name: "Calendar", adds: "Upcoming events" },
	clock: { name: "Clock", adds: "Time and date" },
	text: { name: "Text", adds: "A message or quote" },
	image: { name: "Image", adds: "A picture from the web" },
};

export const WIDGET_TYPES = Object.keys(WIDGETS) as WidgetType[];

export const KINDS: Record<DataKind, string> = {
	number: "A number",
	series: "A chart",
	table: "A table",
	status: "A status list",
	events: "Calendar events",
};
