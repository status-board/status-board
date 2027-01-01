import regular from "@expo-google-fonts/exo/400Regular/Exo_400Regular.ttf?url";
import semibold from "@expo-google-fonts/exo/600SemiBold/Exo_600SemiBold.ttf?url";
import { Board, font } from "@status-board/widgets";
import { sampleDashboard, useSampleData } from "@status-board/widgets/sample";
import { createRoot } from "react-dom/client";
import { useWindowDimensions } from "react-native";

// For testing: ?step=20 holds the sample data still, ?every=20 updates it faster.
const query = new URLSearchParams(location.search);
const option = (name: string) =>
	query.has(name) ? Number(query.get(name)) : undefined;
const options = { step: option("step"), every: option("every") };

function App() {
	const { width, height } = useWindowDimensions();
	const data = useSampleData(options);
	return (
		<Board
			dashboard={sampleDashboard}
			data={data}
			width={width}
			height={height}
		/>
	);
}

async function start() {
	const faces = [
		new FontFace(font.regular, `url(${regular})`),
		new FontFace(font.semibold, `url(${semibold})`),
	];
	// A missing font shouldn't leave the screen empty.
	await Promise.allSettled(
		faces.map(async (face) => document.fonts.add(await face.load())),
	);
	const root = document.getElementById("root");
	if (root) createRoot(root).render(<App />);
}

start();
