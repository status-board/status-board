import type { WidgetData } from "@status-board/schema";
import { View } from "react-native";
import { agenda } from "./agenda.ts";
import { Label } from "./Label.tsx";
import { Note } from "./Note.tsx";
import { useNow } from "./useNow.ts";

type Props = {
	data: Extract<WidgetData, { kind: "events" }>;
	height: number;
	u: number;
};

export function CalendarWidget({ data, height, u }: Props) {
	const rows = agenda(data.events, useNow());
	if (rows.length === 0) return <Note u={u}>Nothing coming up</Note>;
	const rowHeight = 56 * u;
	let shown = Math.min(rows.length, Math.floor(height / rowHeight));
	// A day with nothing under it says nothing.
	if (rows[shown - 1]?.type === "day") shown--;
	if (shown < 1) return <Note u={u}>Too small for a calendar</Note>;
	return (
		<View>
			{rows.slice(0, shown).map((row, i) => (
				<View
					// biome-ignore lint/suspicious/noArrayIndexKey: events can repeat, and a row is its position.
					key={i}
					style={{
						height: rowHeight,
						flexDirection: "row",
						alignItems: row.type === "day" ? "flex-end" : "center",
						paddingBottom: row.type === "day" ? 6 * u : 0,
					}}
				>
					{row.type === "day" ? (
						<Label strong size={30 * u}>
							{row.label}
						</Label>
					) : (
						<>
							<Label muted size={28 * u} style={{ width: 144 * u }}>
								{row.time}
							</Label>
							<Label size={32 * u} style={{ flex: 1 }}>
								{row.title}
							</Label>
						</>
					)}
				</View>
			))}
		</View>
	);
}
