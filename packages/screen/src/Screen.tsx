import { Board, look, screenUnit } from "@status-board/widgets";
import type { View } from "./connection.ts";
import { Drift } from "./Drift.tsx";
import { Code, Message, Offline } from "./Message.tsx";

type Props = {
	view: View | undefined;
	/** The address of the server, such as https://app.status-board.io. */
	server: string;
	width: number;
	height: number;
};

/** Everything a screen can show, from its code to its dashboard. */
export function Screen({ view, server, ...size }: Props) {
	const screen = view?.screen;
	if (!screen) {
		return (
			<Message {...size}>
				{view?.offlineSince ? "Can't reach the server. Still trying." : ""}
			</Message>
		);
	}
	if (screen.state === "pairing") {
		return <Code {...size} code={screen.code} server={server} />;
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
		<Drift color={look(screen.dashboard.theme).page}>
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
		</Drift>
	);
}
