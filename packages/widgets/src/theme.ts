import { type Palette, palette, type Theme, theme } from "@status-board/schema";
import { createContext, useContext } from "react";

/** Each app loads these two fonts under these names. */
export const font = {
	regular: "Exo_400Regular",
	semibold: "Exo_600SemiBold",
} as const;

export type Look = Palette & {
	/** How round the corners are, on a 1920 x 1080 screen. */
	radius: number;
};

const RADIUS = { square: 0, soft: 16, round: 40 } as const;

export function look(theme: Theme): Look {
	return { ...palette(theme), radius: RADIUS[theme.corners] };
}

const LookContext = createContext<Look>(look(theme.parse({})));

export const LookProvider = LookContext.Provider;
export const useLook = () => useContext(LookContext);
