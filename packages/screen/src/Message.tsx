import { font, look } from "@status-board/widgets";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { Drift } from "./Drift.tsx";

const night = look({ preset: "night", colors: {}, corners: "soft" });

type Props = { width: number; height: number; children: ReactNode };

/** A full screen with words on it, for when there is no dashboard to draw. */
export function Message({ width, height, children }: Props) {
	const u = Math.min(width / 1920, height / 1080);
	return (
		<Drift color={night.page}>
			<View
				style={{
					width,
					height,
					padding: 120 * u,
					justifyContent: "center",
				}}
			>
				<Text
					style={{
						fontFamily: font.regular,
						fontSize: 52 * u,
						lineHeight: 74 * u,
						color: night.text,
						maxWidth: 1400 * u,
					}}
				>
					{children}
				</Text>
			</View>
		</Drift>
	);
}

export function Code({
	width,
	height,
	code,
}: Omit<Props, "children"> & { code: string }) {
	const u = Math.min(width / 1920, height / 1080);
	return (
		<Message width={width} height={height}>
			To add this screen, open Screens in Status Board and type{"\n"}
			<Text
				style={{
					fontFamily: font.semibold,
					fontSize: 260 * u,
					lineHeight: 340 * u,
					letterSpacing: 20 * u,
				}}
			>
				{`${code.slice(0, 3)} ${code.slice(3)}`}
			</Text>
		</Message>
	);
}

/** Says that what is on the screen may be out of date. */
export function Offline({ since, u }: { since: number; u: number }) {
	const time = new Date(since).toLocaleString(undefined, {
		day: "numeric",
		month: "short",
		hour: "2-digit",
		minute: "2-digit",
	});
	return (
		<View
			style={{
				position: "absolute",
				right: 72 * u,
				bottom: 6 * u,
				paddingHorizontal: 20 * u,
				paddingVertical: 4 * u,
				borderRadius: 8 * u,
				backgroundColor: night.status.warning,
			}}
		>
			<Text
				style={{
					fontFamily: font.semibold,
					fontSize: 24 * u,
					color: night.page,
				}}
			>
				{`No connection since ${time}`}
			</Text>
		</View>
	);
}
