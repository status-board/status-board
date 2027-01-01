import type { WidgetData } from "@status-board/schema";
import { View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import {
	alignSeries,
	axisTicks,
	barPath,
	labelIndexes,
	linePath,
	lonePoints,
	seriesValues,
} from "./chart.ts";
import { formatNumber, formatTick } from "./format.ts";
import { Label } from "./Label.tsx";
import { Note } from "./Note.tsx";
import { color, seriesColors } from "./theme.ts";

type Props = {
	data: Extract<WidgetData, { kind: "series" }>;
	style: "line" | "bar";
	width: number;
	height: number;
	u: number;
};

const colorOf = (i: number) =>
	seriesColors[i % seriesColors.length] ?? seriesColors[0];

export function ChartWidget({ data, style, width, height, u }: Props) {
	// A fourth color would be hard to tell from the first three.
	const series = data.series.slice(0, seriesColors.length);
	const hidden = data.series.length - series.length;
	const legend = data.series.length > 1;

	const text = 26 * u;
	const line = text * 1.25;
	const left = 84 * u;
	const right = style === "line" ? 96 * u : 0;
	const top = (legend ? line + 20 * u : 0) + line / 2;
	const plotWidth = width - left - right;
	const plotHeight = height - top - line - 14 * u;

	if (plotWidth < 100 * u || plotHeight < 50 * u) {
		return <Note u={u}>Too small for a chart</Note>;
	}

	const ticks = axisTicks(seriesValues(series));
	const low = ticks[0] ?? 0;
	const high = ticks[ticks.length - 1] ?? 1;
	const step = (ticks[1] ?? 1) - low;
	const yAt = (v: number) =>
		top + plotHeight - ((v - low) / (high - low)) * plotHeight;

	const { labels, values } = alignSeries(series);
	const count = labels.length;
	const slot = plotWidth / Math.max(1, count);
	const xAt = (i: number) =>
		style === "bar"
			? left + slot * (i + 0.5)
			: left + (count > 1 ? (i / (count - 1)) * plotWidth : plotWidth / 2);

	// The last reading, unless it's missing.
	const ends = values.map((v) => {
		let at = v.length - 1;
		while (at > 0 && v[at] === undefined) at--;
		return { at, y: v[at] ?? null };
	});

	// With many bars there is less room, so the gaps shrink too.
	const share = (slot * 0.7) / series.length;
	const barGap = Math.min(4 * u, share / 3);
	const barWidth = Math.min(48 * u, share - barGap);
	const groupWidth = barWidth * series.length + barGap * (series.length - 1);
	const labelWidth = 140 * u;

	return (
		<View style={{ width, height }}>
			{legend && (
				<View style={{ flexDirection: "row", height: line }}>
					{series.map((s, i) => (
						<View
							key={s.name}
							style={{
								flexDirection: "row",
								alignItems: "center",
								marginRight: 36 * u,
							}}
						>
							<View
								style={{
									width: 28 * u,
									height: 6 * u,
									borderRadius: 3 * u,
									marginRight: 12 * u,
									backgroundColor: colorOf(i),
								}}
							/>
							<Label muted size={text}>
								{s.name}
							</Label>
						</View>
					))}
					{hidden > 0 && (
						<Label muted size={text}>{`${hidden} more not shown`}</Label>
					)}
				</View>
			)}
			<Svg
				width={width}
				height={height}
				style={{ position: "absolute", left: 0, top: 0 }}
			>
				{ticks.map((t) => (
					<Line
						key={t}
						x1={left}
						x2={left + plotWidth}
						y1={yAt(t)}
						y2={yAt(t)}
						stroke={t === 0 ? color.axis : color.grid}
						strokeWidth={2 * u}
					/>
				))}
				{style === "line"
					? series.map((s, i) => (
							<Path
								key={s.name}
								d={linePath(values[i] ?? [], xAt, yAt)}
								fill="none"
								stroke={colorOf(i)}
								strokeWidth={5 * u}
								strokeLinecap="round"
								strokeLinejoin="round"
							/>
						))
					: values.map((list, i) =>
							list.map((y, j) =>
								!y ? null : (
									<Path
										// biome-ignore lint/suspicious/noArrayIndexKey: labels can repeat, and a bar is its position.
										key={j}
										d={barPath(
											xAt(j) - groupWidth / 2 + i * (barWidth + barGap),
											barWidth,
											yAt(0),
											yAt(y),
											8 * u,
										)}
										fill={colorOf(i)}
									/>
								),
							),
						)}
				{style === "line" &&
					series.map((s, i) =>
						lonePoints(values[i] ?? []).map((j) => (
							<Circle
								key={`${s.name} ${j}`}
								cx={xAt(j)}
								cy={yAt(values[i]?.[j] ?? 0)}
								r={5 * u}
								fill={colorOf(i)}
							/>
						)),
					)}
				{style === "line" &&
					ends.map(({ at, y }, i) =>
						y === null ? null : (
							<Circle
								key={series[i]?.name}
								cx={xAt(at)}
								cy={yAt(y)}
								r={9 * u}
								fill={colorOf(i)}
								stroke={color.surface}
								strokeWidth={4 * u}
							/>
						),
					)}
			</Svg>
			{ticks.map((t) => (
				<Label
					key={t}
					muted
					size={text}
					style={{
						position: "absolute",
						left: 0,
						top: yAt(t) - line / 2,
						width: left - 16 * u,
						textAlign: "right",
					}}
				>
					{formatTick(t, step)}
				</Label>
			))}
			{labelIndexes(count, Math.floor(plotWidth / labelWidth)).map((i) => (
				<Label
					key={i}
					muted
					size={text}
					style={{
						position: "absolute",
						left: xAt(i) - labelWidth / 2,
						top: top + plotHeight + 14 * u,
						width: labelWidth,
						textAlign: "center",
					}}
				>
					{labels[i]}
				</Label>
			))}
			{/* With more lines the values can land on each other, so the legend and axis do the work. */}
			{style === "line" &&
				series.length === 1 &&
				ends.map(({ at, y }) =>
					y === null ? null : (
						<Label
							key={at}
							strong
							size={30 * u}
							style={{
								position: "absolute",
								left: xAt(at) + 20 * u,
								top: yAt(y) - 19 * u,
							}}
						>
							{formatNumber(y)}
						</Label>
					),
				)}
		</View>
	);
}
