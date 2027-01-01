import { Exo_400Regular } from "@expo-google-fonts/exo/400Regular";
import { Exo_600SemiBold } from "@expo-google-fonts/exo/600SemiBold";
import { Board, font } from "@status-board/widgets";
import { sampleDashboard, useSampleData } from "@status-board/widgets/sample";
import { useFonts } from "expo-font";
import { useKeepAwake } from "expo-keep-awake";
import { StatusBar, useWindowDimensions } from "react-native";

// For testing: EXPO_PUBLIC_STEP=20 holds the sample data still, and
// EXPO_PUBLIC_EVERY=20 updates it faster. Expo fills these in when it builds.
const option = (value: string | undefined) =>
	value ? Number(value) : undefined;
const options = {
	step: option(process.env.EXPO_PUBLIC_STEP),
	every: option(process.env.EXPO_PUBLIC_EVERY),
};

export function App() {
	useKeepAwake();
	const { width, height } = useWindowDimensions();
	const data = useSampleData(options);
	const [loaded, error] = useFonts({
		[font.regular]: Exo_400Regular,
		[font.semibold]: Exo_600SemiBold,
	});
	// A missing font shouldn't leave the screen empty.
	if (!loaded && !error) return null;
	return (
		<>
			<StatusBar hidden />
			<Board
				dashboard={sampleDashboard}
				data={data}
				width={width}
				height={height}
			/>
		</>
	);
}
