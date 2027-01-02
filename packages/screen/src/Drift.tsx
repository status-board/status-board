import { screenUnit } from "@status-board/widgets";
import { type ReactNode, useEffect, useState } from "react";
import {
	PixelRatio,
	StyleSheet,
	useWindowDimensions,
	View,
} from "react-native";
import { driftAt, STAY } from "./drift.ts";

type Props = {
	/** The color around the picture, so that its edges don't show. */
	color?: string;
	/** Keeps the picture in its usual place, for comparing screens. */
	still?: boolean;
	children: ReactNode;
};

/**
 * Fills the screen and moves what is in it a little, all the time. Otherwise a
 * picture that stands still for months leaves marks on some TVs.
 */
export function Drift({ color, still = false, children }: Props) {
	const { width, height } = useWindowDimensions();
	const [time, setTime] = useState(Date.now);
	useEffect(() => {
		if (still) return;
		const timer = setInterval(() => setTime(Date.now()), STAY);
		return () => clearInterval(timer);
	}, [still]);

	const ratio = PixelRatio.get();
	const { x, y } = still
		? { x: 0, y: 0 }
		: driftAt(time, screenUnit(width, height) * ratio);
	return (
		<View
			style={[
				StyleSheet.absoluteFill,
				{ overflow: "hidden", backgroundColor: color },
			]}
		>
			<View
				style={[
					StyleSheet.absoluteFill,
					{ transform: [{ translateX: x / ratio }, { translateY: y / ratio }] },
				]}
			>
				{children}
			</View>
		</View>
	);
}
