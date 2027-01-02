export const color = {
	page: "#0d1319",
	surface: "#17202a",
	text: "#f2f5f8",
	textMuted: "#a3b0bd",
	grid: "#2b3744",
	axis: "#435262",
} as const;

/** Checked for color blindness and contrast on `surface`. Keep the order. */
export const seriesColors = ["#338ced", "#e76624", "#00a888"] as const;

/** Each app loads these two fonts under these names. */
export const font = {
	regular: "Exo_400Regular",
	semibold: "Exo_600SemiBold",
} as const;
