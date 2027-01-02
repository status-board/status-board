import type { ReactNode } from "react";
import { type StyleProp, Text, type TextStyle } from "react-native";
import { color, font } from "./theme.ts";

type Props = {
	size: number;
	children: ReactNode;
	strong?: boolean;
	muted?: boolean;
	style?: StyleProp<TextStyle>;
};

/** One line of text that measures the same on every screen. */
export function Label({ size, children, strong, muted, style }: Props) {
	return (
		<Text
			allowFontScaling={false}
			numberOfLines={1}
			style={[
				{
					fontFamily: strong ? font.semibold : font.regular,
					fontSize: size,
					lineHeight: size * 1.25,
					color: muted ? color.textMuted : color.text,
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
