type Picture = {
	file: string;
	width: number;
	height: number;
	draw?: "icon" | "logo";
	/** How much of the picture the logo may take up. */
	fill: number;
	/** Filled with the brand color. Otherwise it is see-through. */
	background: boolean;
};

const solid = { background: true } as const;

/** Apple TV moves the layers apart when someone selects the icon. */
const layers = (width: number, height: number): Picture[] => [
	{
		file: `apple-icon-front-${width}x${height}.png`,
		width,
		height,
		draw: "icon",
		// The edges get cut off while the icon moves.
		fill: 0.6,
		background: false,
	},
	{
		file: `apple-icon-back-${width}x${height}.png`,
		width,
		height,
		fill: 0,
		...solid,
	},
];

const shelf = (width: number, height: number): Picture => ({
	file: `apple-shelf-${width}x${height}.png`,
	width,
	height,
	draw: "logo",
	fill: 0.5,
	...solid,
});

/** Every picture that the two stores ask for, in the sizes that they want. */
export const images: Picture[] = [
	...layers(400, 240),
	...layers(800, 480),
	...layers(1280, 768),
	shelf(1920, 720),
	shelf(3840, 1440),
	shelf(2320, 720),
	shelf(4640, 1440),
	{
		file: "android-banner.png",
		width: 320,
		height: 180,
		draw: "logo",
		fill: 0.8,
		...solid,
	},
	// Android cuts this to a circle or another shape, and only promises to keep
	// the middle 66 of its 108 parts.
	{
		file: "android-icon-front.png",
		width: 1024,
		height: 1024,
		draw: "icon",
		fill: 0.42,
		background: false,
	},
	{
		file: "android-icon.png",
		width: 1024,
		height: 1024,
		draw: "icon",
		fill: 0.62,
		...solid,
	},
	// Shows while the app starts.
	{
		file: "start.png",
		width: 640,
		height: 640,
		draw: "icon",
		fill: 1,
		background: false,
	},
	// These three go in the Play Console, not in the app.
	{
		file: "store/play-icon.png",
		width: 512,
		height: 512,
		draw: "icon",
		fill: 0.62,
		...solid,
	},
	{
		file: "store/play-tv-banner.png",
		width: 1280,
		height: 720,
		draw: "logo",
		fill: 0.7,
		...solid,
	},
	{
		file: "store/play-feature-graphic.png",
		width: 1024,
		height: 500,
		draw: "logo",
		fill: 0.7,
		...solid,
	},
];
