import {
	DATA_KIND,
	type Dashboard,
	type Widget,
	type WidgetData,
} from "@status-board/schema";
import { memo } from "react";
import { View } from "react-native";
import { ChartWidget } from "./ChartWidget.tsx";
import { Label } from "./Label.tsx";
import { boardArea, HEADER, screenUnit, widgetRect } from "./layout.ts";
import { NumberWidget } from "./NumberWidget.tsx";
import { TableWidget } from "./TableWidget.tsx";
import { color } from "./theme.ts";

type Props = {
	dashboard: Dashboard;
	/** The latest data for each dataset id. */
	data: Record<string, WidgetData | undefined>;
	width: number;
	height: number;
};

/** Draws a whole dashboard into a box of the given size. */
export function Board({ dashboard, data, width, height }: Props) {
	const u = screenUnit(width, height);
	const area = boardArea(width, height);
	const grid = { width: area.width, height: area.height - HEADER * u };
	return (
		<View style={{ width, height, backgroundColor: color.page }}>
			<View style={{ position: "absolute", left: area.x, top: area.y }}>
				<Label strong size={44 * u}>
					{dashboard.name}
				</Label>
			</View>
			{dashboard.widgets.map((widget) => {
				const rect = widgetRect(widget.position, dashboard.grid, grid, u);
				return (
					<WidgetCard
						key={widget.id}
						widget={widget}
						data={"datasetId" in widget ? data[widget.datasetId] : undefined}
						x={area.x + rect.x}
						y={area.y + HEADER * u + rect.y}
						width={rect.width}
						height={rect.height}
						u={u}
					/>
				);
			})}
		</View>
	);
}

type CardProps = {
	widget: Widget;
	data: WidgetData | undefined;
	x: number;
	y: number;
	width: number;
	height: number;
	u: number;
};

/** Only redraws when its own data changes. */
const WidgetCard = memo(function WidgetCard(props: CardProps) {
	const { widget, x, y, width, height, u } = props;
	const padding = 32 * u;
	const title = widget.title ? 56 * u : 0;
	return (
		<View
			style={{
				position: "absolute",
				left: x,
				top: y,
				width,
				height,
				padding,
				borderRadius: 16 * u,
				backgroundColor: color.surface,
				overflow: "hidden",
			}}
		>
			{widget.title && (
				<View style={{ height: title }}>
					<Label muted size={30 * u}>
						{widget.title}
					</Label>
				</View>
			)}
			<Content
				widget={widget}
				data={props.data}
				width={width - 2 * padding}
				height={height - 2 * padding - title}
				u={u}
			/>
		</View>
	);
});

function Content({ widget, data, ...size }: Omit<CardProps, "x" | "y">) {
	const kind = DATA_KIND[widget.type];
	if (kind && !data) return <Note u={size.u}>Waiting for data</Note>;
	if (kind && data?.kind !== kind) {
		return <Note u={size.u}>This data doesn't fit this widget</Note>;
	}
	if (widget.type === "number" && data?.kind === "number") {
		return <NumberWidget data={data} {...size} />;
	}
	if (widget.type === "chart" && data?.kind === "series") {
		return <ChartWidget data={data} style={widget.style} {...size} />;
	}
	if (widget.type === "table" && data?.kind === "table") {
		return <TableWidget data={data} height={size.height} u={size.u} />;
	}
	return <Note u={size.u}>This screen can't show this widget yet</Note>;
}

function Note({ u, children }: { u: number; children: string }) {
	return (
		<View style={{ flex: 1, justifyContent: "center" }}>
			<Label muted size={30 * u}>
				{children}
			</Label>
		</View>
	);
}
