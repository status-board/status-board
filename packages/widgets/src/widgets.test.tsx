import { dashboard, type WidgetData } from "@status-board/schema";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Board } from "./Board.tsx";
import { axisTicks, barPath, labelIndexes, linePath } from "./chart.ts";
import { formatNumber, formatTick } from "./format.ts";
import { boardArea, screenUnit, widgetRect } from "./layout.ts";
import { sampleDashboard, sampleData } from "./sample.ts";
import { visibleRows } from "./TableWidget.tsx";

describe("layout", () => {
	const grid = { columns: 3, rows: 2 };
	const place = (width: number, height: number) => {
		const area = boardArea(width, height);
		const position = { x: 1, y: 0, w: 2, h: 1 };
		return widgetRect(position, grid, area, screenUnit(width, height));
	};

	it("puts widgets in the same place on Android TV and in a browser", () => {
		const browser = place(1920, 1080);
		const tv = place(960, 540);
		for (const key of ["x", "y", "width", "height"] as const) {
			expect(tv[key] * 2).toBeCloseTo(browser[key]);
		}
	});

	it("fills the area exactly", () => {
		const area = boardArea(1920, 1080);
		const r = widgetRect({ x: 0, y: 0, w: 3, h: 2 }, grid, area, 1);
		expect(r.width).toBeCloseTo(area.width);
		expect(r.height).toBeCloseTo(area.height);
	});
});

describe("chart", () => {
	it.each([
		[
			[3, 17],
			[0, 5, 10, 15, 20],
		],
		[
			[-4, 6],
			[-5, 0, 5, 10],
		],
		[
			[0.1, 0.3],
			[0, 0.1, 0.2, 0.3],
		],
		[
			[0, 0],
			[0, 1],
		],
		[[], [0, 1]],
	])("picks round axis values for %j", (values, ticks) => {
		expect(axisTicks(values)).toEqual(ticks);
	});

	it("leaves a gap where a value is missing", () => {
		const points = [1, 2, null, 4, 5].map((y, i) => ({ x: `${i}`, y }));
		expect(
			linePath(
				points,
				(i) => i,
				(v) => v,
			),
		).toBe("M0 1L1 2M3 4L4 5");
	});

	it("draws bars above and below zero from the same baseline", () => {
		expect(barPath(0, 10, 100, 40, 4)).toMatch(/^M0 100V44Q0 40 .*V100Z$/);
		expect(barPath(0, 10, 100, 160, 4)).toMatch(/^M0 100V156Q0 160 .*V100Z$/);
	});

	it("thins out labels and keeps the last one", () => {
		expect(labelIndexes(10, 4)).toEqual([0, 3, 6, 9]);
		expect(labelIndexes(5, 10)).toEqual([0, 1, 2, 3, 4]);
		expect(labelIndexes(0, 4)).toEqual([]);
	});
});

it("formats numbers", () => {
	expect(formatNumber(1234.567)).toBe("1,234.57");
	expect([999, 12_500, -3_000_000, 2e9].map(formatTick)).toEqual([
		"999",
		"12.5K",
		"-3M",
		"2B",
	]);
});

it("keeps a line free to say how many rows are hidden", () => {
	expect(visibleRows(5, 5)).toBe(5);
	expect(visibleRows(6, 5)).toBe(4);
	expect(visibleRows(6, 0)).toBe(0);
});

describe("Board", () => {
	const render = (widgets: unknown[], data: Record<string, WidgetData> = {}) =>
		renderToStaticMarkup(
			<Board
				dashboard={dashboard.parse({
					formatVersion: 1,
					name: "Test",
					grid: { columns: 1, rows: 1 },
					widgets,
				})}
				data={data}
				width={1920}
				height={1080}
			/>,
		);
	const at = { x: 0, y: 0, w: 1, h: 1 };
	const number = { id: "a", type: "number", datasetId: "d", position: at };

	it("draws every sample widget", () => {
		const html = renderToStaticMarkup(
			<Board
				dashboard={sampleDashboard}
				data={sampleData(20)}
				width={1920}
				height={1080}
			/>,
		);
		for (const text of ["Open pull requests", "Production", "3 more"]) {
			expect(html).toContain(text);
		}
		expect(html).not.toMatch(/NaN|Waiting|can&#x27;t|doesn&#x27;t/);
	});

	it("says when there is no data yet", () => {
		expect(render([number])).toContain("Waiting for data");
	});

	it("says when the data is the wrong kind", () => {
		const d: WidgetData = { kind: "table", columns: ["A"], rows: [] };
		expect(render([number], { d })).toContain("fit this widget");
	});

	it("says when it can't draw a widget", () => {
		expect(render([{ id: "a", type: "clock", position: at }])).toContain(
			"show this widget yet",
		);
	});

	it("draws an empty series and a single point", () => {
		const chart = { ...number, type: "chart" };
		for (const points of [[], [{ x: "Mon", y: 5 }]]) {
			const d: WidgetData = {
				kind: "series",
				series: [{ name: "A", points }],
			};
			expect(render([chart], { d })).not.toMatch(/NaN|Infinity/);
		}
	});

	it("says how many series it leaves out", () => {
		const d: WidgetData = {
			kind: "series",
			series: ["A", "B", "C", "D", "E"].map((name) => ({
				name,
				points: [{ x: "Mon", y: 1 }],
			})),
		};
		expect(render([{ ...number, type: "chart" }], { d })).toContain(
			"2 more not shown",
		);
	});
});
