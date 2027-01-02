import type { ReactNode } from "react";
import { Platform, type StyleProp, Text, type TextStyle } from "react-native";
import { font, useLook } from "./theme.ts";

type Props = {
	size: number;
	children: ReactNode;
	strong?: boolean;
	muted?: boolean;
	lines?: number;
	lineHeight?: number;
	style?: StyleProp<TextStyle>;
};

/** How tall Exo's own lines are, compared with the font size. */
const FONT_LINE = 1.329;

/**
 * Apple TV only centers text in lines that are taller than the font's own. In
 * ours, large text sits too high, and the tops of letters such as Å are cut off.
 */
function lower(size: number, lineHeight: number): TextStyle | undefined {
	if (Platform.OS !== "ios") return undefined;
	// Measured on a screenshot, Apple TV already draws it about a pixel lower.
	const gap = Math.round((size * FONT_LINE - lineHeight) / 2) - 1;
	return gap > 0 ? { paddingTop: gap, marginBottom: -gap } : undefined;
}

/** Text that measures the same on every screen. One line, unless told otherwise. */
export function Label({
	size,
	children,
	strong,
	muted,
	lines = 1,
	lineHeight = size * 1.25,
	style,
}: Props) {
	const look = useLook();
	return (
		<Text
			allowFontScaling={false}
			numberOfLines={lines}
			style={[
				{
					fontFamily: strong ? font.semibold : font.regular,
					fontSize: size,
					lineHeight,
					color: muted ? look.textMuted : look.text,
					// Android adds space above and below text that browsers don't.
					includeFontPadding: false,
				},
				lower(size, lineHeight),
				style,
			]}
		>
			{children}
		</Text>
	);
}
