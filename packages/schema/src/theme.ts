import { z } from "zod";

const hex = z
	.string()
	.regex(/^#[0-9a-f]{6}$/i, "Use a color such as #1f6fd0")
	.transform((c) => c.toLowerCase());

/** The colors people choose. Everything else is worked out from these. */
export type BaseColors = { page: string; surface: string; text: string };

export const PRESETS = {
	night: { page: "#0d1319", surface: "#17202a", text: "#f2f5f8" },
	black: { page: "#000000", surface: "#141414", text: "#f5f5f5" },
	blueprint: { page: "#0a2a47", surface: "#0f3a5f", text: "#eef6fd" },
	day: { page: "#e3e8ed", surface: "#ffffff", text: "#17202a" },
	paper: { page: "#e9e2d0", surface: "#f7f3e8", text: "#2b2618" },
} as const satisfies Record<string, BaseColors>;

export type PresetName = keyof typeof PRESETS;
export const PRESET_NAMES = Object.keys(PRESETS) as [
	PresetName,
	...PresetName[],
];

export const theme = z.object({
	preset: z.enum(PRESET_NAMES).default("night"),
	/** Replaces some of the preset's colors. `accent` is the first chart color. */
	colors: z
		.object({
			page: hex.optional(),
			surface: hex.optional(),
			text: hex.optional(),
			accent: hex.optional(),
		})
		.default({}),
	corners: z.enum(["square", "soft", "round"]).default("soft"),
});

export type Theme = z.infer<typeof theme>;

/** Every color a widget can use. */
export type Palette = BaseColors & {
	textMuted: string;
	grid: string;
	axis: string;
	series: readonly [string, string, string];
	status: { ok: string; warning: string; down: string; unknown: string };
};

/**
 * Both sets were checked for color blindness and contrast on the presets. Keep
 * the order.
 */
const SERIES = {
	dark: ["#338ced", "#e76624", "#00a888"],
	light: ["#1f6fd0", "#d9480f", "#00805f"],
} as const;

const STATUS = {
	dark: { ok: "#2fb55f", warning: "#e0a100", down: "#f0605f" },
	light: { ok: "#0a7d33", warning: "#9a6700", down: "#c62828" },
} as const;

const channels = (color: string) =>
	[1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));

/** `share` 1 gives `over`, 0 gives `under`. */
function mix(over: string, under: string, share: number): string {
	const below = channels(under);
	return `#${channels(over)
		.map((c, i) => Math.round(c * share + (below[i] ?? 0) * (1 - share)))
		.map((c) => c.toString(16).padStart(2, "0"))
		.join("")}`;
}

function luminance(color: string): number {
	const [r = 0, g = 0, b = 0] = channels(color).map((c) => {
		const v = c / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio, from 1 (the same) to 21 (black on white). */
export function contrast(a: string, b: string): number {
	const [low = 0, high = 0] = [luminance(a), luminance(b)].sort(
		(x, y) => x - y,
	);
	return (high + 0.05) / (low + 0.05);
}

export function palette({ preset, colors }: Theme): Palette {
	const { accent, ...chosen } = colors;
	const base: BaseColors = { ...PRESETS[preset] };
	for (const key of ["page", "surface", "text"] as const) {
		base[key] = chosen[key] ?? base[key];
	}
	const { surface, text } = base;
	// Mid-tone backgrounds go with whichever set stands out more.
	const mode =
		contrast("#ffffff", surface) >= contrast("#000000", surface)
			? "dark"
			: "light";
	const [first, second, third] = SERIES[mode];
	// Muted text still has to be readable from across a room.
	let share = 0.64;
	while (share < 1 && contrast(mix(text, surface, share), surface) < 4.5) {
		share += 0.04;
	}
	const textMuted = mix(text, surface, Math.min(1, share));
	return {
		...base,
		textMuted,
		grid: mix(text, surface, 0.1),
		axis: mix(text, surface, 0.22),
		series: [accent ?? first, second, third],
		status: { ...STATUS[mode], unknown: textMuted },
	};
}

/** What would be hard to read, in words for the person choosing the colors. */
export function themeProblems(theme: Theme): string[] {
	const p = palette(theme);
	const problems: string[] = [];
	if (contrast(p.text, p.surface) < 4.5) {
		problems.push("The text is hard to read on the widgets.");
	}
	if (contrast(p.text, p.page) < 4.5) {
		problems.push("The dashboard name is hard to read on the background.");
	}
	if (p.series.some((c) => contrast(c, p.surface) < 3)) {
		problems.push("Some chart colors are hard to see on the widgets.");
	}
	return problems;
}
