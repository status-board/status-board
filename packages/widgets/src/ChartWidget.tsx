import type { WidgetData } from "@status-board/schema";
import { View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import {
	axisTicks,
	barPath,
	labelIndexes,
	linePath,
	seriesValues,
} from "./chart.ts";
import { formatNumber, formatTick } from "./format.ts";
import { Label } from "./Label.tsx";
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

	const ticks = axisTicks(seriesValues(series));
	const low = ticks[0] ?? 0;
	const high = ticks[ticks.length - 1] ?? 1;
	const yAt = (v: number) =>
		top + plotHeight - ((v - low) / (high - low)) * plotHeight;

	const labels = series.reduce<string[]>(
		(longest, s) =>
			s.points.length > longest.length ? s.points.map((p) => p.x) : longest,
		[],
	);
	const count = labels.length;
	const slot = plotWidth / Math.max(1, count);
	const xAt = (i: number) =>
		style === "bar"
			? left + slot * (i + 0.5)
			: left + (count > 1 ? (i / (count - 1)) * plotWidth : plotWidth / 2);

	const barGap = 4 * u;
	const barWidth = Math.min(
		48 * u,
		(slot * 0.7 - barGap * (series.length - 1)) / series.length,
	);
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
								d={linePath(s.points, xAt, yAt)}
								fill="none"
								stroke={colorOf(i)}
								strokeWidth={5 * u}
								strokeLinecap="round"
								strokeLinejoin="round"
							/>
						))
					: series.map((s, i) =>
							s.points.map((p, j) =>
								p.y === null || p.y === 0 ? null : (
									<Path
										// biome-ignore lint/suspicious/noArrayIndexKey: labels can repeat, and a bar is its position.
										key={j}
										d={barPath(
											xAt(j) - groupWidth / 2 + i * (barWidth + barGap),
											barWidth,
											yAt(0),
											yAt(p.y),
											8 * u,
										)}
										fill={colorOf(i)}
									/>
								),
							),
						)}
				{style === "line" &&
					series.map((s, i) => {
						const last = s.points.length - 1;
						const y = s.points[last]?.y;
						return y === undefined || y === null ? null : (
							<Circle
								key={s.name}
								cx={xAt(last)}
								cy={yAt(y)}
								r={9 * u}
								fill={colorOf(i)}
								stroke={color.surface}
								strokeWidth={4 * u}
							/>
						);
					})}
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
					{formatTick(t)}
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
				series.map((s) => {
					const last = s.points.length - 1;
					const y = s.points[last]?.y;
					return y === undefined || y === null ? null : (
						<Label
							key={s.name}
							strong
							size={30 * u}
							style={{
								position: "absolute",
								left: xAt(last) + 20 * u,
								top: yAt(y) - 19 * u,
							}}
						>
							{formatNumber(y)}
						</Label>
					);
				})}
		</View>
	);
}
