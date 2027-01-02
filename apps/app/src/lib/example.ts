import "server-only";
import {
	type Dashboard,
	dashboard,
	type WidgetData,
} from "@status-board/schema";
import { UserError } from "@status-board/server";
import { core } from "./core";

const DATA: Record<string, WidgetData> = {
	"Example: open orders": { kind: "number", value: 128, previous: 114 },
	"Example: visitors": {
		kind: "series",
		series: [
			{
				name: "Visitors",
				points: [620, 710, 685, 940, 1020, 480, 455].map((y, i) => ({
					x: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i] ?? "",
					y,
				})),
			},
		],
	},
	"Example: services": {
		kind: "status",
		items: [
			{ name: "Website", state: "ok", detail: "84 ms" },
			{ name: "Payments", state: "warning", detail: "Slow" },
			{ name: "Email", state: "ok", detail: "120 ms" },
		],
	},
};

/** A finished dashboard with made-up data, to take apart and learn from. */
export async function createExample(orgId: string): Promise<string> {
	const { datasets, dashboards, limits } = core();
	const existing = await datasets.list(orgId);
	// Making a second example shouldn't add the same data again.
	const find = (name: string) =>
		existing.find((d) => d.name === name && d.source.type === "fixed");

	// Checked first, so that it doesn't stop halfway and leave only the data.
	const [boards, room] = await Promise.all([
		limits.usage(orgId, "dashboards"),
		limits.usage(orgId, "datasets"),
	]);
	if (boards?.full) throw new UserError(boards.full);
	const missing = Object.keys(DATA).filter((name) => !find(name)).length;
	if (room && missing > 0 && room.used + missing > room.limit) {
		throw new UserError(
			`The example needs room for ${missing} more datasets, and the free beta has ${room.limit} per team. Start empty, or delete some data first.`,
		);
	}

	const ids: string[] = [];
	for (const [name, data] of Object.entries(DATA)) {
		ids.push(
			find(name)?.id ??
				(await datasets.create(orgId, {
					name,
					source: { type: "fixed", data },
				})),
		);
	}
	const [orders, visitors, services] = ids;
	const at = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
	const board: Dashboard = dashboard.parse({
		formatVersion: 1,
		name: "Example",
		grid: { columns: 6, rows: 4 },
		widgets: [
			{
				id: "orders",
				type: "number",
				title: "Open orders",
				datasetId: orders,
				position: at(0, 0, 2, 2),
			},
			{
				id: "visitors",
				type: "chart",
				title: "Visitors this week",
				style: "bar",
				datasetId: visitors,
				position: at(2, 0, 4, 2),
			},
			{
				id: "services",
				type: "status",
				title: "Services",
				datasetId: services,
				position: at(0, 2, 3, 2),
			},
			{ id: "clock", type: "clock", position: at(3, 2, 3, 1) },
			{
				id: "note",
				type: "text",
				text: "Click a widget to change it.",
				position: at(3, 3, 3, 1),
			},
		],
	});
	return dashboards.create(orgId, board);
}
