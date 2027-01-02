import regular from "@expo-google-fonts/exo/400Regular/Exo_400Regular.ttf?url";
import semibold from "@expo-google-fonts/exo/600SemiBold/Exo_600SemiBold.ttf?url";
import { Board, font, screenUnit } from "@status-board/widgets";
import { sampleDashboard, useSampleData } from "@status-board/widgets/sample";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useWindowDimensions } from "react-native";
import { connect, type View } from "./connection.ts";
import { Code, Message, Offline } from "./Message.tsx";
import { reloadOnUpdate } from "./update.ts";

const link = location.hash.slice(1);
// The link's token is a password, so it shouldn't stay in the address bar.
if (link) history.replaceState(null, "", location.pathname + location.search);

function Screen() {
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

	const screen = view?.screen;
	if (!screen) {
		return (
			<Message {...size}>
				{view?.offlineSince ? "Can't reach the server. Still trying." : ""}
			</Message>
		);
	}
	if (screen.state === "pairing") {
		return <Code {...size} code={screen.code} server={location.origin} />;
	}
	if (screen.state === "busy") {
		return (
			<Message {...size}>
				Too many new screens are waiting to be added. This one shows a code as
				soon as there is room.
			</Message>
		);
	}
	if (screen.state === "empty") {
		return (
			<Message {...size}>
				{`${screen.screen} is ready. Choose a dashboard for it and publish it, and it will appear here.`}
			</Message>
		);
	}
	return (
		<>
			<Board
				{...size}
				dashboard={screen.dashboard}
				data={screen.data}
				stale={screen.stale}
			/>
			{view.offlineSince && (
				<Offline
					since={view.offlineSince}
					u={screenUnit(size.width, size.height)}
				/>
			)}
		</>
	);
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
		<Board {...size} dashboard={sampleDashboard} data={useSampleData(sample)} />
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
	if (root) createRoot(root).render(useSample ? <Sample /> : <Screen />);
}

start();
