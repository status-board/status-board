import { dashboard, type WidgetData } from "@status-board/schema";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { agenda } from "./agenda.ts";
import { Board } from "./Board.tsx";
import { clockText } from "./ClockWidget.tsx";
import {
	alignSeries,
	axisTicks,
	barPath,
	labelIndexes,
	linePath,
	lonePoints,
} from "./chart.ts";
import { countLines, fitText } from "./fitText.ts";
import { formatNumber, formatTick } from "./format.ts";
import { boardArea, screenUnit, widgetRect } from "./layout.ts";
import { difference } from "./NumberWidget.tsx";
import { qrPath } from "./QrCode.tsx";
import { byUrgency } from "./StatusWidget.tsx";
import { sampleDashboard, sampleData } from "./sample.ts";
import { visibleRows } from "./visibleRows.ts";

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

	it("leaves a gap for a missing value, but not for a label the series lacks", () => {
		const values = [1, 2, null, 4, undefined, 6];
		expect(
			linePath(
				values,
				(i) => i,
				(v) => v,
			),
		).toBe("M0 1L1 2M3 4L5 6");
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

describe("alignSeries", () => {
	const series = (name: string, points: Record<string, number | null>) => ({
		name,
		points: Object.entries(points).map(([x, y]) => ({ x, y })),
	});

	it("keeps each reading under its own label", () => {
		expect(
			alignSeries([
				series("A", { Mon: 1, Wed: 3 }),
				series("B", { Tue: 5, Wed: null }),
				series("C", { Wed: 7, Thu: 8 }),
			]),
		).toEqual({
			labels: ["Tue", "Mon", "Wed", "Thu"],
			values: [
				[undefined, 1, 3, undefined],
				[5, undefined, null, undefined],
				[undefined, undefined, 7, 8],
			],
		});
		expect(
			alignSeries([
				series("A", { Mon: 1, Wed: 3 }),
				series("B", { Mon: 4, Tue: 5, Wed: 6 }),
			]).labels,
		).toEqual(["Mon", "Tue", "Wed"]);
	});

	it("keeps repeated labels when every series has the same ones", () => {
		const points = ["M", "T", "W", "T"].map((x, y) => ({ x, y }));
		expect(alignSeries([{ name: "A", points }])).toEqual({
			labels: ["M", "T", "W", "T"],
			values: [[0, 1, 2, 3]],
		});
	});
});

it("finds readings that a line can't show", () => {
	expect(lonePoints([1, null, 2, null])).toEqual([0, 2]);
	expect(lonePoints([1, undefined, 2, null, 0])).toEqual([4]);
	expect(lonePoints([null, undefined])).toEqual([]);
});

it("handles more values than a function can take as arguments", () => {
	expect(axisTicks(new Array(300_000).fill(4))).toEqual([0, 1, 2, 3, 4]);
});

describe("numbers", () => {
	it("rounds, but never shows a small value as zero", () => {
		expect([1234.567, 0, 0.004, -0.00012, 3e-9].map(formatNumber)).toEqual([
			"1,234.57",
			"0",
			"0.004",
			"-0.00012",
			"3e-9",
		]);
	});

	it.each([
		[[12_500, 10_000], 500, ["12.5K", "10K"]],
		[[-3_000_000, 2e9], 1e6, ["-3M", "2B"]],
		[[0, 0.0005, 0.001, 0.0015], 0.0005, ["0", "0.0005", "0.001", "0.0015"]],
		[[2e-7, 4e-7], 2e-7, ["2e-7", "4e-7"]],
	])("tells the axis values %j apart", (values, step, labels) => {
		expect(values.map((v) => formatTick(v, step))).toEqual(labels);
	});

	it("ignores rounding errors when comparing", () => {
		expect(difference(0.1 + 0.2, 0.3)).toBe(0);
		expect(formatNumber(difference(5.004, 5))).toBe("0.004");
	});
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
		// A newer server can send a widget that this screen has never heard of.
		const newer = { ...sampleDashboard.widgets[0], type: "hologram" } as never;
		const html = renderToStaticMarkup(
			<Board
				dashboard={{ ...sampleDashboard, widgets: [newer] }}
				data={{}}
				width={1920}
				height={1080}
			/>,
		);
		expect(html).toContain("show this widget yet");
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

	it("keeps bars inside their space when there are many", () => {
		const points = Array.from({ length: 365 }, (_, i) => ({ x: `${i}`, y: 5 }));
		const series = ["A", "B", "C"].map((name) => ({ name, points }));
		const html = render([{ ...number, type: "chart", style: "bar" }], {
			d: { kind: "series", series },
		});
		const bars = [...html.matchAll(/d="M([\d.]+) [^"]*?H([\d.]+)Q([\d.]+)/g)]
			.map(([, left, , right]) => [Number(left), Number(right)] as const)
			.sort((a, b) => a[0] - b[0]);
		expect(bars).toHaveLength(365 * 3);
		bars.forEach(([left, right], i) => {
			expect(right).toBeGreaterThan(left);
			expect(left).toBeGreaterThanOrEqual(bars[i - 1]?.[1] ?? 0);
		});
	});

	it("says when a table or chart has too little room", () => {
		const small = (type: string, d: WidgetData) =>
			renderToStaticMarkup(
				<Board
					dashboard={dashboard.parse({
						formatVersion: 1,
						name: "Test",
						grid: { columns: 1, rows: 5 },
						widgets: [{ ...number, type, title: "Small" }],
					})}
					data={{ d }}
					width={1920}
					height={1080}
				/>,
			);
		const rows = [["a"], ["b"]];
		expect(small("table", { kind: "table", columns: ["A"], rows })).toContain(
			"Too small for a table",
		);
		const points = [{ x: "Mon", y: 1 }];
		expect(
			small("chart", { kind: "series", series: [{ name: "A", points }] }),
		).toContain("Too small for a chart");
	});
});

describe("agenda", () => {
	// 10 pm on Friday in New York, which is already Saturday in UTC.
	const now = Date.parse("2027-01-02T03:00:00Z");
	const event = (
		title: string,
		start: string,
		end?: string,
		allDay = false,
	) => ({
		title,
		start,
		...(end && { end }),
		allDay,
	});
	const text = (events: Parameters<typeof agenda>[0]) =>
		agenda(events, now).map((r) =>
			r.type === "day" ? r.label : `${r.time} ${r.title}`,
		);

	it("uses the days of the screen's own time zone", () => {
		expect(
			text([
				event("Standup", "2027-01-02T14:30:00Z"),
				event("Late call", "2027-01-02T04:00:00Z"),
			]),
		).toEqual(["Today", "11:00 PM Late call", "Tomorrow", "09:30 AM Standup"]);
	});

	it("keeps an all-day event on its own date", () => {
		const day = (d: string) => `${d}T00:00:00Z`;
		expect(
			text([
				event("Holiday", day("2027-01-01"), day("2027-01-02"), true),
				event("Over", day("2026-12-31"), day("2027-01-01"), true),
			]),
		).toEqual(["Today", "All day Holiday"]);
	});

	it("leaves out what has finished and keeps what is still going on", () => {
		expect(
			text([
				event("Done", "2027-01-02T01:00:00Z", "2027-01-02T02:00:00Z"),
				event("Release", "2026-12-31T15:00:00Z", "2027-01-02T20:00:00Z"),
			]),
		).toEqual(["Today", "Now Release"]);
	});
});

describe("text", () => {
	it("wraps at spaces and breaks words that are too long", () => {
		expect(countLines("one two three", 7)).toBe(2);
		expect(countLines("one\n\ntwo", 20)).toBe(3);
		expect(countLines("abcdefghij", 4)).toBe(3);
	});

	it("gets smaller as the text gets longer, and cuts off at the end", () => {
		const short = fitText("Ship it", 800, 400);
		const long = fitText("Ship it ".repeat(30), 800, 400);
		const endless = fitText("Ship it ".repeat(900), 800, 400);
		expect(short.size).toBeGreaterThan(long.size);
		for (const fit of [short, long, endless]) {
			expect(fit.lines * fit.lineHeight).toBeLessThanOrEqual(400);
		}
	});
});

it("shows the clock in the chosen time zone", () => {
	const now = Date.parse("2027-01-02T03:05:00Z");
	const clock = { showDate: true, timeZone: "Asia/Tokyo" };
	expect(clockText({ ...clock, hours: "24" }, now)).toEqual({
		time: "12:05",
		date: "Saturday, January 2",
	});
	expect(
		clockText({ hours: "12", showDate: true, timeZone: undefined }, now).time,
	).toMatch(/^10:05\sPM$/);
	expect(
		clockText({ ...clock, timeZone: "UTC", hours: "24" }, now - 3 * 3_600_000)
			.time,
	).toBe("00:05");
});

it("lists problems first", () => {
	const items = (["ok", "unknown", "down", "warning"] as const).map(
		(state) => ({ name: state, state }),
	);
	expect(byUrgency(items).map((i) => i.state)).toEqual([
		"down",
		"warning",
		"unknown",
		"ok",
	]);
});

it("says so when data is old, but only if there is any", () => {
	const html = (data: Record<string, WidgetData>) =>
		renderToStaticMarkup(
			<Board
				dashboard={sampleDashboard}
				data={data}
				stale={{ prs: "2027-01-01T15:00:00Z" }}
				width={1920}
				height={1080}
			/>,
		);
	expect(html(sampleData(20)).match(/Last updated/g)).toHaveLength(1);
	expect(html({})).not.toContain("Last updated");
});

it("uses the dashboard's theme", () => {
	const html = renderToStaticMarkup(
		<Board
			dashboard={{
				...sampleDashboard,
				showName: false,
				theme: { preset: "day", colors: {}, corners: "square" },
			}}
			data={sampleData(20)}
			width={1920}
			height={1080}
		/>,
	);
	expect(html).toContain("rgba(227,232,237,1.00)");
	expect(html).toContain("#1f6fd0");
	expect(html).not.toContain("Engineering (sample data)");
});

describe("QR code", () => {
	it("draws dark squares that touch in one piece", () => {
		const rows = ["##.#", "....", ".###"].map((row) =>
			Array.from(row, (square) => square === "#"),
		);
		expect(qrPath(rows)).toBe("M0 0h2v1H0zM3 0h1v1H3zM1 2h3v1H1z");
	});
});
