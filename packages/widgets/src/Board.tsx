import {
	DATA_KIND,
	type Dashboard,
	datasetOf,
	type Widget,
	type WidgetData,
} from "@status-board/schema";
import { memo, useMemo } from "react";
import { View } from "react-native";
import { CalendarWidget } from "./CalendarWidget.tsx";
import { ChartWidget } from "./ChartWidget.tsx";
import { ClockWidget } from "./ClockWidget.tsx";
import { ImageWidget } from "./ImageWidget.tsx";
import { Label } from "./Label.tsx";
import { boardArea, gridArea, screenUnit, widgetRect } from "./layout.ts";
import { Note } from "./Note.tsx";
import { NumberWidget } from "./NumberWidget.tsx";
import { StatusWidget } from "./StatusWidget.tsx";
import { TableWidget } from "./TableWidget.tsx";
import { TextWidget } from "./TextWidget.tsx";
import { LookProvider, look, useLook } from "./theme.ts";

type Props = {
	dashboard: Dashboard;
	/** The latest data for each dataset id. */
	data: Record<string, WidgetData | undefined>;
	/** When each dataset that has stopped updating last worked. */
	stale?: Record<string, string | undefined>;
	width: number;
	height: number;
};

/** Draws a whole dashboard into a box of the given size. */
export function Board({ dashboard, data, stale, width, height }: Props) {
	const u = screenUnit(width, height);
	const board = boardArea(width, height);
	const area = gridArea(width, height, dashboard);
	const theme = useMemo(() => look(dashboard.theme), [dashboard.theme]);
	return (
		<LookProvider value={theme}>
			<View style={{ width, height, backgroundColor: theme.page }}>
				{dashboard.showName && (
					<View
						style={{
							position: "absolute",
							left: board.x,
							top: board.y,
							width: board.width,
						}}
					>
						<Label strong size={44 * u}>
							{dashboard.name}
						</Label>
					</View>
				)}
				{dashboard.widgets.map((widget) => {
					const rect = widgetRect(widget.position, dashboard.grid, area, u);
					const id = datasetOf(widget);
					return (
						<WidgetCard
							key={widget.id}
							widget={widget}
							data={id ? data[id] : undefined}
							staleSince={id ? stale?.[id] : undefined}
							x={area.x + rect.x}
							y={area.y + rect.y}
							width={rect.width}
							height={rect.height}
							u={u}
						/>
					);
				})}
			</View>
		</LookProvider>
	);
}

type PreviewProps = {
	widget: Widget;
	data: WidgetData | undefined;
	width: number;
	height: number;
	/** The size of one 1920 x 1080 pixel. */
	u: number;
};

/** Draws one widget by itself, for trying out its data. */
export function WidgetPreview(props: PreviewProps) {
	return (
		<View style={{ width: props.width, height: props.height }}>
			<WidgetCard {...props} x={0} y={0} staleSince={undefined} />
		</View>
	);
}

type CardProps = {
	widget: Widget;
	data: WidgetData | undefined;
	staleSince: string | undefined;
	x: number;
	y: number;
	width: number;
	height: number;
	u: number;
};

/** An old number that looks current is worse than no number. */
function staleText(since: string): string {
	return `Last updated ${new Date(since).toLocaleString(undefined, {
		day: "numeric",
		month: "short",
		hour: "2-digit",
		minute: "2-digit",
	})}`;
}

/** Only redraws when its own data changes. */
const WidgetCard = memo(function WidgetCard(props: CardProps) {
	const { widget, data, staleSince, x, y, width, height, u } = props;
	const theme = useLook();
	// A picture without a title goes right to the edges.
	const bare = widget.type === "image" && !widget.title && widget.url;
	const padding = bare ? 0 : 32 * u;
	const title = widget.title ? 56 * u : 0;
	const footer = staleSince && data ? 40 * u : 0;
	return (
		<View
			style={{
				position: "absolute",
				left: x,
				top: y,
				width,
				height,
				padding,
				borderRadius: theme.radius * u,
				backgroundColor: theme.surface,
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
			<View style={{ height: height - 2 * padding - title - footer }}>
				<Content
					widget={widget}
					data={data}
					width={width - 2 * padding}
					height={height - 2 * padding - title - footer}
					u={u}
				/>
			</View>
			{footer > 0 && staleSince && (
				<View style={{ height: footer, justifyContent: "flex-end" }}>
					<Label size={24 * u} style={{ color: theme.status.warning }}>
						{staleText(staleSince)}
					</Label>
				</View>
			)}
		</View>
	);
});

type ContentProps = Pick<
	CardProps,
	"widget" | "data" | "width" | "height" | "u"
>;

function Content({ widget, data, ...size }: ContentProps) {
	const { u, height } = size;
	const kind = DATA_KIND[widget.type];
	if (kind && !datasetOf(widget)) return <Note u={u}>No data chosen</Note>;
	if (kind && !data) return <Note u={u}>Waiting for data</Note>;
	if (kind && data?.kind !== kind) {
		return <Note u={u}>This data doesn't fit this widget</Note>;
	}
	if (widget.type === "number" && data?.kind === "number") {
		return <NumberWidget data={data} {...size} />;
	}
	if (widget.type === "chart" && data?.kind === "series") {
		return <ChartWidget data={data} style={widget.style} {...size} />;
	}
	if (widget.type === "table" && data?.kind === "table") {
		return <TableWidget data={data} height={height} u={u} />;
	}
	if (widget.type === "status" && data?.kind === "status") {
		return <StatusWidget data={data} {...size} />;
	}
	if (widget.type === "calendar" && data?.kind === "events") {
		return <CalendarWidget data={data} height={height} u={u} />;
	}
	if (widget.type === "image") {
		if (!widget.url) return <Note u={u}>No image chosen</Note>;
		const { url, fit, title } = widget;
		return <ImageWidget url={url} fit={fit} title={title} {...size} />;
	}
	if (widget.type === "text") {
		if (!widget.text.trim()) return <Note u={u}>No text yet</Note>;
		const { text, attribution } = widget;
		return <TextWidget text={text} attribution={attribution} {...size} />;
	}
	if (widget.type === "clock") return <ClockWidget widget={widget} {...size} />;
	return <Note u={u}>This screen can't show this widget yet</Note>;
}
