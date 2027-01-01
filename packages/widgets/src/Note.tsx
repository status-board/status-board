import { View } from "react-native";
import { Label } from "./Label.tsx";

/** Shown in place of a widget that can't be drawn. */
export function Note({ u, children }: { u: number; children: string }) {
	return (
		<View style={{ flex: 1, justifyContent: "center" }}>
			<Label muted size={30 * u}>
				{children}
			</Label>
		</View>
	);
}
