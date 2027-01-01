import { View } from "react-native";
import { fitText } from "./fitText.ts";
import { Label } from "./Label.tsx";

type Props = {
	text: string;
	attribution: string | undefined;
	width: number;
	height: number;
	u: number;
};

export function TextWidget({ text, attribution, width, height, u }: Props) {
	const footer = attribution ? 56 * u : 0;
	const fit = fitText(text, width / u, (height - footer) / u);
	return (
		<View style={{ flex: 1, justifyContent: "center" }}>
			<Label
				size={fit.size * u}
				lines={fit.lines}
				style={{ lineHeight: fit.lineHeight * u }}
			>
				{text}
			</Label>
			{attribution && (
				<Label muted size={30 * u} style={{ marginTop: 18 * u }}>
					{attribution}
				</Label>
			)}
		</View>
	);
}
