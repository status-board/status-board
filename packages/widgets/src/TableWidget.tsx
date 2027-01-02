import type { WidgetData } from "@status-board/schema";
import { View } from "react-native";
import { formatNumber } from "./format.ts";
import { Label } from "./Label.tsx";
import { Note } from "./Note.tsx";
import { color } from "./theme.ts";

type Props = {
	data: Extract<WidgetData, { kind: "table" }>;
	height: number;
	u: number;
};

/** How many rows fit, leaving room to say how many don't. */
export function visibleRows(total: number, fit: number): number {
	return total <= fit ? total : Math.max(0, fit - 1);
}

export function TableWidget({ data, height, u }: Props) {
	const rowHeight = 60 * u;
	const fit = Math.floor(height / rowHeight) - 1;
	const shown = visibleRows(data.rows.length, fit);
	if (fit < 0 || (shown === 0 && data.rows.length > 0)) {
		return <Note u={u}>Too small for a table</Note>;
	}
	const numeric = data.columns.map(
		(_, c) =>
			data.rows.some((r) => typeof r[c] === "number") &&
			data.rows.every((r) => typeof r[c] === "number" || r[c] === null),
	);
	const cell = (c: number) =>
		({
			flex: c === 0 ? 2 : 1,
			paddingRight: c === data.columns.length - 1 ? 0 : 20 * u,
			textAlign: numeric[c] ? "right" : "left",
		}) as const;
	const row = {
		flexDirection: "row",
		alignItems: "center",
		height: rowHeight,
	} as const;
	return (
		<View>
			<View style={row}>
				{data.columns.map((name, c) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: names can repeat, and a column is its position.
					<Label key={c} muted size={26 * u} style={cell(c)}>
						{name}
					</Label>
				))}
			</View>
			{data.rows.slice(0, shown).map((values, r) => (
				<View
					// biome-ignore lint/suspicious/noArrayIndexKey: rows have no id, and reusing the view is cheaper.
					key={r}
					style={[row, { borderTopWidth: 2 * u, borderTopColor: color.grid }]}
				>
					{values.map((value, c) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: a cell is its position.
						<Label key={c} size={30 * u} style={cell(c)}>
							{value === null
								? "–"
								: typeof value === "number"
									? formatNumber(value)
									: value}
						</Label>
					))}
				</View>
			))}
			{shown < data.rows.length && (
				<View
					style={[row, { borderTopWidth: 2 * u, borderTopColor: color.grid }]}
				>
					<Label
						muted
						size={26 * u}
					>{`${data.rows.length - shown} more`}</Label>
				</View>
			)}
		</View>
	);
}
