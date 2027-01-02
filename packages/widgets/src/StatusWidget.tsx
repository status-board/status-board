import type { WidgetData } from "@status-board/schema";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Label } from "./Label.tsx";
import { Note } from "./Note.tsx";
import { useLook } from "./theme.ts";
import { visibleRows } from "./visibleRows.ts";

type StatusData = Extract<WidgetData, { kind: "status" }>;
type State = StatusData["items"][number]["state"];

type Props = {
	data: StatusData;
	width: number;
	height: number;
	u: number;
};

/** Each state has its own shape, so nobody has to tell the colors apart. */
const SHAPE: Record<State, string> = {
	// A tick, a triangle with a mark, a cross and a dash.
	ok: "M16 0a16 16 0 1 0 0 32a16 16 0 1 0 0-32zM13.5 23.5L6.5 16.5L9.3 13.7L13.5 17.9L22.7 8.7L25.5 11.5z",
	warning: "M16 1L32 30H0zM14.3 11V20H17.7V11zM14.3 22.6V26H17.7V22.6z",
	down: "M0 0H32V32H0zM9 6.2L6.2 9L13.2 16L6.2 23L9 25.8L16 18.8L23 25.8L25.8 23L18.8 16L25.8 9L23 6.2L16 13.2z",
	unknown: "M16 0a16 16 0 1 0 0 32a16 16 0 1 0 0-32zM8 14.2H24V17.8H8z",
};

const WORD: Record<State, string> = {
	ok: "OK",
	warning: "Warning",
	down: "Down",
	unknown: "Unknown",
};

const URGENCY: State[] = ["down", "warning", "unknown", "ok"];

/** Problems first, so they're never among the ones that don't fit. */
export function byUrgency(items: StatusData["items"]): StatusData["items"] {
	return [...items].sort(
		(a, b) => URGENCY.indexOf(a.state) - URGENCY.indexOf(b.state),
	);
}

export function StatusWidget({ data, width, height, u }: Props) {
	const look = useLook();
	if (data.items.length === 0) return <Note u={u}>Nothing to check yet</Note>;
	const rowHeight = 64 * u;
	const columns = Math.max(1, Math.floor(width / (620 * u)));
	const fit = Math.floor(height / rowHeight) * columns;
	const shown = visibleRows(data.items.length, fit);
	if (shown === 0) return <Note u={u}>Too small for a list</Note>;
	const hidden = data.items.length - shown;
	const gap = 48 * u;
	return (
		<View style={{ flexDirection: "row", flexWrap: "wrap" }}>
			{byUrgency(data.items)
				.slice(0, shown)
				.map((item, i) => (
					<View
						// biome-ignore lint/suspicious/noArrayIndexKey: names can repeat, and a row is its position.
						key={i}
						style={{
							width: (width - gap * (columns - 1)) / columns,
							marginRight: i % columns === columns - 1 ? 0 : gap,
							height: rowHeight,
							flexDirection: "row",
							alignItems: "center",
						}}
					>
						<Svg
							width={30 * u}
							height={30 * u}
							viewBox="0 0 32 32"
							style={{ marginRight: 20 * u }}
						>
							<Path
								d={SHAPE[item.state]}
								fill={look.status[item.state]}
								fillRule="evenodd"
							/>
						</Svg>
						<Label size={32 * u} style={{ flex: 1, marginRight: 20 * u }}>
							{item.name}
						</Label>
						<Label
							muted
							size={28 * u}
							style={{ flexShrink: 0, maxWidth: "50%" }}
						>
							{item.detail ?? WORD[item.state]}
						</Label>
					</View>
				))}
			{hidden > 0 && (
				<View style={{ height: rowHeight, justifyContent: "center" }}>
					<Label muted size={26 * u}>{`${hidden} more`}</Label>
				</View>
			)}
		</View>
	);
}
