import { describe, expect, it } from "vitest";
import { dashboard, widgetData } from "./index.ts";

const at = (x: number, y: number, w = 1, h = 1) => ({ x, y, w, h });
const clock = (id: string, position = at(0, 0)) => ({
	id,
	type: "clock",
	position,
});
const board = (...widgets: unknown[]) => ({
	formatVersion: 1,
	name: "Engineering",
	grid: { columns: 4, rows: 2 },
	widgets,
});
const errors = (input: unknown) =>
	dashboard
		.safeParse(input)
		.error?.issues.map((i) => `${i.path.join(".")}: ${i.message}`);

describe("dashboard", () => {
	it("accepts widgets that touch and fill the grid", () => {
		expect(
			errors(board(clock("a", at(0, 0, 2, 2)), clock("b", at(2, 0, 2, 2)))),
		).toBeUndefined();
	});

	it("fills in defaults", () => {
		const parsed = dashboard.parse(
			board({ id: "a", type: "chart", datasetId: "d", position: at(0, 0) }),
		);
		expect(parsed.widgets[0]).toMatchObject({ style: "line" });
	});

	it("rejects a widget that sticks out of the grid", () => {
		expect(errors(board(clock("a", at(3, 0, 2, 1))))).toEqual([
			"widgets.0.position: Widget is outside the grid",
		]);
	});

	it("rejects overlapping widgets", () => {
		expect(
			errors(board(clock("a", at(0, 0, 2, 2)), clock("b", at(1, 1)))),
		).toEqual(['widgets.1.position: Widget overlaps "a"']);
	});

	it("rejects repeated ids", () => {
		expect(errors(board(clock("a"), clock("a", at(1, 0))))).toEqual([
			'widgets.1.id: Another widget already has the id "a"',
		]);
	});

	it.each([
		[
			"a data widget without a dataset",
			{ id: "a", type: "number", position: at(0, 0) },
		],
		["an unknown time zone", { ...clock("a"), timeZone: "Mars/Olympus" }],
		[
			"an image that isn't http",
			{
				id: "a",
				type: "image",
				url: "javascript:alert(1)",
				position: at(0, 0),
			},
		],
		["an unknown widget", { id: "a", type: "hologram", position: at(0, 0) }],
	])("rejects %s", (_, widget) => {
		expect(dashboard.safeParse(board(widget)).success).toBe(false);
	});

	it("rejects a format version it doesn't know", () => {
		expect(dashboard.safeParse({ ...board(), formatVersion: 2 }).success).toBe(
			false,
		);
	});
});

describe("widget data", () => {
	it("allows gaps in a series", () => {
		const points = [
			{ x: "Mon", y: 3 },
			{ x: "Tue", y: null },
		];
		expect(
			widgetData.safeParse({
				kind: "series",
				series: [{ name: "Deploys", points }],
			}).success,
		).toBe(true);
	});

	it("rejects a table row with a missing cell", () => {
		expect(
			widgetData.safeParse({
				kind: "table",
				columns: ["Name", "Count"],
				rows: [["api"]],
			}).success,
		).toBe(false);
	});
});
