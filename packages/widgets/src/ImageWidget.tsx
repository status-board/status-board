import { useState } from "react";
import { Image, View } from "react-native";
import { Note } from "./Note.tsx";

type Props = {
	url: string;
	fit: "contain" | "cover";
	title: string | undefined;
	width: number;
	height: number;
	u: number;
};

export function ImageWidget({ url, fit, title, width, height, u }: Props) {
	// Remembers which address failed, so that a new one gets its own try.
	const [failed, setFailed] = useState<string>();
	if (failed === url) return <Note u={u}>The image didn't load</Note>;
	return (
		<View>
			<Image
				source={{ uri: url }}
				accessibilityLabel={title ?? "Image"}
				resizeMode={fit}
				onError={() => setFailed(url)}
				style={{ width, height }}
			/>
		</View>
	);
}
