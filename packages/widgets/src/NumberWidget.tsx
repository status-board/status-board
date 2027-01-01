import type { WidgetData } from "@status-board/schema";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { formatNumber } from "./format.ts";
import { Label } from "./Label.tsx";
import { useLook } from "./theme.ts";

type Props = {
	data: Extract<WidgetData, { kind: "number" }>;
	width: number;
	height: number;
	u: number;
};

/** Subtracting decimals leaves tiny errors, which aren't a change. */
export function difference(value: number, previous: number): number {
	const change = value - previous;
	const noise = 1e-9 * Math.max(Math.abs(value), Math.abs(previous));
	return Math.abs(change) <= noise ? 0 : change;
}

export function NumberWidget({ data, width, height, u }: Props) {
	const look = useLook();
	const text = formatNumber(data.value) + (data.unit ?? "");
	// Digits are about 0.62 of the font size wide.
	const size = Math.min(width / (text.length * 0.62), height * 0.5, 180 * u);
	const change =
		data.previous === undefined
			? undefined
			: difference(data.value, data.previous);
	return (
		<View style={{ flex: 1, justifyContent: "center" }}>
			<Label strong size={size}>
				{text}
			</Label>
			{change !== undefined && (
				<View style={{ flexDirection: "row", alignItems: "center" }}>
					{change !== 0 && (
						<Svg
							width={20 * u}
							height={18 * u}
							viewBox="0 0 20 18"
							style={{ marginRight: 12 * u }}
						>
							<Path
								d={change > 0 ? "M10 0L20 18H0Z" : "M10 18L0 0H20Z"}
								fill={look.textMuted}
							/>
						</Svg>
					)}
					<Label muted size={30 * u}>
						{change === 0
							? "No change"
							: `${formatNumber(Math.abs(change))}${data.unit ?? ""} from ${formatNumber(data.previous ?? 0)}${data.unit ?? ""}`}
					</Label>
				</View>
			)}
		</View>
	);
}
