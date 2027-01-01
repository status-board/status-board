import { describe, expect, it } from "vitest";
import {
	contrast,
	dashboard,
	freePosition,
	PRESET_NAMES,
	palette,
	publishProblems,
	secrets,
	source,
	theme,
	themeProblems,
	widgetData,
} from "./index.ts";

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
			"a data widget with an empty dataset id",
			{ id: "a", type: "number", datasetId: "", position: at(0, 0) },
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

describe("publishing", () => {
	it("lists what each unfinished widget still needs", () => {
		const draft = dashboard.parse({
			...board(
				{ id: "a", type: "number", position: at(0, 0) },
				{ id: "b", type: "image", position: at(1, 0) },
				{ id: "c", type: "text", text: " ", position: at(2, 0) },
				{ id: "d", type: "chart", datasetId: "x", position: at(3, 0) },
				clock("e", at(0, 1)),
			),
		});
		expect(publishProblems(draft).map((p) => p.widgetId)).toEqual([
			"a",
			"b",
			"c",
		]);
	});
});

describe("freePosition", () => {
	const draft = dashboard.parse(board(clock("a", at(0, 0, 3, 1))));

	it("finds the first gap that is big enough", () => {
		expect(freePosition(draft, 1, 1)).toEqual(at(3, 0));
		expect(freePosition(draft, 2, 1)).toEqual(at(0, 1, 2, 1));
	});

	it("finds nothing when nothing fits", () => {
		expect(freePosition(draft, 2, 2)).toBeUndefined();
	});
});

describe("theme", () => {
	it.each(PRESET_NAMES)("%s is easy to read", (preset) => {
		const t = theme.parse({ preset });
		const p = palette(t);
		expect(themeProblems(t)).toEqual([]);
		expect(contrast(p.textMuted, p.surface)).toBeGreaterThanOrEqual(4.5);
		for (const c of Object.values(p.status)) {
			expect(contrast(c, p.surface)).toBeGreaterThanOrEqual(3);
		}
	});

	it("switches the other colors when the widgets become light", () => {
		const p = palette(
			theme.parse({ colors: { surface: "#FFFFFF", text: "#111111" } }),
		);
		expect(p.surface).toBe("#ffffff");
		expect(p.series[0]).toBe("#1f6fd0");
	});

	it("says which colors can't be read", () => {
		const t = theme.parse({
			colors: { text: "#1b2530", accent: "#1a2633" },
		});
		expect(themeProblems(t)).toHaveLength(3);
	});

	it("rejects anything that isn't a plain color", () => {
		expect(
			theme.safeParse({ colors: { page: "red;position:fixed" } }).success,
		).toBe(false);
	});
});

describe("source", () => {
	it.each([
		["a file address", { type: "calendar", url: "file:///etc/passwd" }],
		[
			"a repository with a path in it",
			{ type: "github", repo: "a/b/../../user", show: "issues" },
		],
		["an uptime check without sites", { type: "uptime", sites: [] }],
	])("rejects %s", (_, input) => {
		expect(source.safeParse(input).success).toBe(false);
	});

	it("rejects secrets that would add another header", () => {
		expect(secrets.safeParse({ "X-Key": "a\r\nHost: b" }).success).toBe(false);
		expect(secrets.safeParse({ Authorization: "Bearer abc" }).success).toBe(
			true,
		);
	});
});
