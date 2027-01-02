import { Drift } from "@status-board/screen";
import { font, look, screenUnit } from "@status-board/widgets";
import { type ReactNode, useEffect } from "react";
import {
	BackHandler,
	Pressable,
	Text,
	TVEventControl,
	useWindowDimensions,
	View,
} from "react-native";

export const night = look({ preset: "night", colors: {}, corners: "soft" });

/** The size of one pixel on a 1920 x 1080 screen. */
export function useUnit(): number {
	const { width, height } = useWindowDimensions();
	return screenUnit(width, height);
}

/** A full screen with a question on it. */
export function Page({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	const u = useUnit();
	return (
		<Drift color={night.page}>
			<View
				style={{
					flex: 1,
					padding: 120 * u,
					gap: 32 * u,
					justifyContent: "center",
					alignItems: "flex-start",
				}}
			>
				<Text
					style={{
						fontFamily: font.semibold,
						fontSize: 72 * u,
						color: night.text,
					}}
				>
					{title}
				</Text>
				{children}
			</View>
		</Drift>
	);
}

export function Words({
	children,
	warning,
}: {
	children: ReactNode;
	warning?: boolean;
}) {
	const u = useUnit();
	return (
		<Text
			style={{
				fontFamily: font.regular,
				fontSize: 40 * u,
				lineHeight: 56 * u,
				maxWidth: 1400 * u,
				color: warning ? night.status.warning : night.textMuted,
			}}
		>
			{children}
		</Text>
	);
}

export function Button({
	children,
	onPress,
	first,
}: {
	children: string;
	onPress: () => void;
	/** Starts out selected. */
	first?: boolean;
}) {
	const u = useUnit();
	return (
		<Pressable
			accessibilityRole="button"
			hasTVPreferredFocus={first}
			onPress={onPress}
			style={({ focused }) => ({
				minWidth: 640 * u,
				paddingHorizontal: 40 * u,
				paddingVertical: 20 * u,
				borderRadius: night.radius * u,
				backgroundColor: focused ? night.text : night.surface,
			})}
		>
			{({ focused }) => (
				<Text
					style={{
						fontFamily: font.semibold,
						fontSize: 40 * u,
						color: focused ? night.page : night.text,
					}}
				>
					{children}
				</Text>
			)}
		</Pressable>
	);
}

/** What the remote's back button does. Without this it leaves the app. */
export function useBack(onBack: (() => void) | undefined) {
	useEffect(() => {
		if (!onBack) return;
		// Apple wants this button to leave the app, except where it goes back.
		TVEventControl.enableTVMenuKey();
		const listener = BackHandler.addEventListener("hardwareBackPress", () => {
			onBack();
			return true;
		});
		return () => {
			listener.remove();
			TVEventControl.disableTVMenuKey();
		};
	}, [onBack]);
}
