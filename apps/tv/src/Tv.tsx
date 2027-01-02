import {
	connect,
	Drift,
	Message,
	Screen,
	type View,
} from "@status-board/screen";
import { font } from "@status-board/widgets";
import { fetch } from "expo/fetch";
import { useKeepAwake } from "expo-keep-awake";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
	AppState,
	Pressable,
	StyleSheet,
	Text,
	useWindowDimensions,
} from "react-native";
import { PRIVACY } from "./address.ts";
import { Guard } from "./Guard.tsx";
import { secureImages } from "./images.ts";
import { Setup } from "./Setup.tsx";
import { only } from "./server.ts";
import { memory } from "./storage.ts";
import { Button, night, Page, useBack, useUnit, Words } from "./ui.tsx";

/** Long enough that nobody does it by accident. */
const HOLD = 3000;
/** Settings that someone left open shouldn't hide the dashboard for good. */
const SETTINGS_CLOSE = 5 * 60_000;

export function Tv() {
	const [chosen, setChosen] = useState({ server: memory.server(), times: 0 });
	function choose(server: string) {
		memory.choose(server);
		setChosen(({ times }) => ({ server, times: times + 1 }));
	}
	if (!chosen.server) return <Setup onChoose={choose} />;
	return (
		<Connected key={chosen.times} server={chosen.server} onChoose={choose} />
	);
}

function watchAppState(onChange: () => void) {
	const listener = AppState.addEventListener("change", onChange);
	return () => listener.remove();
}

/** Whether the app is on the screen. Android opens it before it says so. */
const useVisible = () =>
	useSyncExternalStore(
		watchAppState,
		() => AppState.currentState !== "background",
	);

type Props = { server: string; onChoose: (server: string) => void };

function Connected({ server, onChoose }: Props) {
	const size = useWindowDimensions();
	const visible = useVisible();
	const [view, setView] = useState<View>();
	const [page, setPage] = useState<"screen" | "settings" | "server">("screen");
	const close = useCallback(() => setPage("screen"), []);

	useEffect(() => {
		// Timers stop in the background. Starting again asks right away on return.
		if (!visible) return;
		return connect({
			store: memory.store,
			linkToken: "",
			fetch: only(server, fetch),
			saveEvery: 60_000,
			onChange: (next) => setView(secureImages(next)),
		});
	}, [server, visible]);

	useEffect(() => {
		if (page === "screen") return;
		const timer = setTimeout(close, SETTINGS_CLOSE);
		return () => clearTimeout(timer);
	}, [page, close]);

	if (page === "server") {
		return (
			<Setup
				onCancel={close}
				onChoose={(next) => (next === server ? close() : onChoose(next))}
			/>
		);
	}
	if (page === "settings") {
		return (
			<Settings
				server={server}
				onClose={close}
				onPair={() => onChoose(server)}
				onServer={() => setPage("server")}
			/>
		);
	}
	const state = view?.screen?.state;
	return (
		<>
			{(state === "showing" || state === "empty") && <KeepAwake />}
			<Guard
				view={view}
				fallback={
					<Message {...size}>
						This app can't show what the server sent. Look for an update in this
						TV's app store.
					</Message>
				}
			>
				<Screen {...size} view={view} server={server} />
			</Guard>
			{view && state !== "showing" && <Hint server={server} />}
			<Pressable
				hasTVPreferredFocus
				accessibilityLabel="Hold for settings"
				delayLongPress={HOLD}
				onLongPress={() => setPage("settings")}
				tvParallaxProperties={{ enabled: false }}
				style={StyleSheet.absoluteFill}
			/>
		</>
	);
}

/** Only for a TV that someone gave a job. Until then it may go to sleep. */
function KeepAwake() {
	useKeepAwake();
	return null;
}

/** Left out on a dashboard, where it would be in the way. */
function Hint({ server }: { server: string }) {
	const u = useUnit();
	return (
		<Drift>
			<Text
				style={{
					position: "absolute",
					left: 120 * u,
					bottom: 72 * u,
					fontFamily: font.regular,
					fontSize: 32 * u,
					color: night.textMuted,
				}}
			>
				{`Server: ${server}. For settings, hold the middle button of the remote.`}
			</Text>
		</Drift>
	);
}

function Settings(props: {
	server: string;
	onClose: () => void;
	onPair: () => void;
	onServer: () => void;
}) {
	useBack(props.onClose);
	return (
		<Page title="Settings">
			<Words>{`This TV belongs to ${props.server}.`}</Words>
			<Button first onPress={props.onClose}>
				Back
			</Button>
			<Button onPress={props.onPair}>Pair again</Button>
			<Button onPress={props.onServer}>Change server</Button>
			<Words>
				Pairing again or changing the server takes the dashboard off this TV
				until you add it again. Remove the old screen in Status Board.
			</Words>
			<Words>{`Privacy policy: ${PRIVACY}`}</Words>
		</Page>
	);
}
