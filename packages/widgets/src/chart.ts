import type { WidgetData } from "@status-board/schema";

type SeriesData = Extract<WidgetData, { kind: "series" }>;
export type Series = SeriesData["series"][number];

/** Round axis values that cover the data and always include zero. */
export function axisTicks(values: number[], count = 4): number[] {
	const low = Math.min(0, ...values);
	const high = Math.max(0, ...values);
	if (low === high) return [0, 1];
	const rough = (high - low) / count;
	const power = 10 ** Math.floor(Math.log10(rough));
	const step = ([1, 2, 5].find((n) => n * power >= rough) ?? 10) * power;
	const first = Math.floor(low / step);
	const last = Math.ceil(high / step);
	return Array.from({ length: last - first + 1 }, (_, i) =>
		Number(((first + i) * step).toPrecision(12)),
	);
}

export function seriesValues(series: Series[]): number[] {
	return series.flatMap((s) =>
		s.points.flatMap((p) => (p.y === null ? [] : [p.y])),
	);
}

const px = (n: number) => Math.round(n * 100) / 100;

/** A missing value ends the line, and the next value starts a new one. */
export function linePath(
	points: Series["points"],
	xAt: (index: number) => number,
	yAt: (value: number) => number,
): string {
	let path = "";
	let drawing = false;
	points.forEach(({ y }, i) => {
		if (y === null) {
			drawing = false;
			return;
		}
		path += `${drawing ? "L" : "M"}${px(xAt(i))} ${px(yAt(y))}`;
		drawing = true;
	});
	return path;
}

/** A bar with rounded corners at the value and square ones at zero. */
export function barPath(
	x: number,
	width: number,
	zero: number,
	value: number,
	radius: number,
): string {
	const r = Math.min(radius, width / 2, Math.abs(zero - value));
	const inward = value < zero ? r : -r;
	return `M${px(x)} ${px(zero)}V${px(value + inward)}Q${px(x)} ${px(value)} ${px(x + r)} ${px(value)}H${px(x + width - r)}Q${px(x + width)} ${px(value)} ${px(x + width)} ${px(value + inward)}V${px(zero)}Z`;
}

/** Evenly spaced labels, always with the last one. */
export function labelIndexes(length: number, max: number): number[] {
	if (length === 0) return [];
	const step = Math.ceil(length / Math.max(1, max));
	const indexes: number[] = [];
	for (let i = length - 1; i >= 0; i -= step) indexes.unshift(i);
	return indexes;
}
