import type { ReactNode } from "react";
import { type StyleProp, Text, type TextStyle } from "react-native";
import { font, useLook } from "./theme.ts";

type Props = {
	size: number;
	children: ReactNode;
	strong?: boolean;
	muted?: boolean;
	lines?: number;
	style?: StyleProp<TextStyle>;
};

/** Text that measures the same on every screen. One line, unless told otherwise. */
export function Label({
	size,
	children,
	strong,
	muted,
	lines = 1,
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
					lineHeight: size * 1.25,
					color: muted ? look.textMuted : look.text,
					// Android adds space above and below text that browsers don't.
					includeFontPadding: false,
				},
				style,
			]}
		>
			{children}
		</Text>
	);
}
