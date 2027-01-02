import regular from "@expo-google-fonts/exo/400Regular/Exo_400Regular.ttf?url";
import semibold from "@expo-google-fonts/exo/600SemiBold/Exo_600SemiBold.ttf?url";
import { connect, Drift, Screen, type View } from "@status-board/screen";
import { Board, font, look } from "@status-board/widgets";
import { sampleDashboard, useSampleData } from "@status-board/widgets/sample";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useWindowDimensions } from "react-native";
import { reloadOnUpdate } from "./update.ts";

const link = location.hash.slice(1);
// The link's token is a password, so it shouldn't stay in the address bar.
if (link) history.replaceState(null, "", location.pathname + location.search);

function Player() {
	const size = useWindowDimensions();
	const [view, setView] = useState<View>();
	useEffect(
		() =>
			connect({
				store: localStorage,
				linkToken: link,
				fetch: (...args) => fetch(...args),
				onChange: setView,
			}),
		[],
	);
	useEffect(() => reloadOnUpdate(), []);

	return <Screen {...size} view={view} server={location.origin} />;
}

// For testing without a server: ?step=20 holds the sample data still, and
// ?every=20 updates it faster.
const query = new URLSearchParams(location.search);
const option = (name: string) =>
	query.has(name) ? Number(query.get(name)) : undefined;
const sample = { step: option("step"), every: option("every") };

function Sample() {
	const size = useWindowDimensions();
	return (
		<Drift
			color={look(sampleDashboard.theme).page}
			still={sample.step !== undefined}
		>
			<Board
				{...size}
				dashboard={sampleDashboard}
				data={useSampleData(sample)}
			/>
		</Drift>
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
	const useSample = sample.step !== undefined || sample.every !== undefined;
	if (root) createRoot(root).render(useSample ? <Sample /> : <Player />);
}

start();
