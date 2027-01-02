import type { Widget } from "@status-board/schema";
import { View } from "react-native";
import { Label } from "./Label.tsx";
import { useNow } from "./useNow.ts";

type Clock = Pick<
	Extract<Widget, { type: "clock" }>,
	"timeZone" | "hours" | "showDate"
>;

type Props = { widget: Clock; width: number; height: number; u: number };

export function clockText({ timeZone, hours }: Clock, now: number) {
	const zone = timeZone ? { timeZone } : {};
	return {
		time: new Date(now).toLocaleTimeString(hours === "12" ? "en-US" : "en-GB", {
			...zone,
			hour: hours === "12" ? "numeric" : "2-digit",
			minute: "2-digit",
			hour12: hours === "12",
		}),
		date: new Date(now).toLocaleDateString(undefined, {
			...zone,
			weekday: "long",
			day: "numeric",
			month: "long",
		}),
	};
}

export function ClockWidget({ widget, width, height, u }: Props) {
	const { time, date } = clockText(widget, useNow());
	const size = Math.min(
		width / (time.length * 0.62),
		height * (widget.showDate ? 0.55 : 0.75),
		260 * u,
	);
	return (
		<View style={{ flex: 1, justifyContent: "center" }}>
			<Label strong size={size}>
				{time}
			</Label>
			{widget.showDate && (
				<Label muted size={34 * u}>
					{date}
				</Label>
			)}
		</View>
	);
}
