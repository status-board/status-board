import { font, look, QrCode } from "@status-board/widgets";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { Drift } from "./Drift.tsx";

const night = look({ preset: "night", colors: {}, corners: "soft" });

type Props = {
	width: number;
	height: number;
	children: ReactNode;
	/** A picture on the right. */
	beside?: ReactNode;
};

/** A full screen with words on it, for when there is no dashboard to draw. */
export function Message({ width, height, children, beside }: Props) {
	const u = Math.min(width / 1920, height / 1080);
	return (
		<Drift color={night.page}>
			<View
				style={{
					width,
					height,
					padding: 120 * u,
					flexDirection: "row",
					alignItems: "center",
					justifyContent: "space-between",
				}}
			>
				<Text
					style={{
						fontFamily: font.regular,
						fontSize: 52 * u,
						lineHeight: 74 * u,
						color: night.text,
						maxWidth: 1400 * u,
						flexShrink: 1,
					}}
				>
					{children}
				</Text>
				{beside}
			</View>
		</Drift>
	);
}

export function Code({
	width,
	height,
	code,
	server,
}: Omit<Props, "children" | "beside"> & { code: string; server: string }) {
	const u = Math.min(width / 1920, height / 1080);
	const address = `${server}/pair`;
	return (
		<Message
			width={width}
			height={height}
			beside={
				<QrCode
					text={`${address}?code=${code}`}
					label={`QR code for ${address}`}
					size={560 * u}
				/>
			}
		>
			To add this screen, scan the QR code, or open{"\n"}
			<Text style={{ fontFamily: font.semibold }}>
				{address.replace(/^https?:\/\//, "")}
			</Text>
			{"\n"}on your phone or computer and enter{"\n"}
			<Text
				style={{
					fontFamily: font.semibold,
					fontSize: 220 * u,
					lineHeight: 300 * u,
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
