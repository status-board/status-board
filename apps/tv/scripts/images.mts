// Draws the icons, banners and top shelf pictures from the logo files: pnpm images
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { images } from "./sizes.mts";

const BRAND = "#005ba4";
const path = (relative: string) => join(import.meta.dirname, relative);

/** The logo is one blue on nothing, which turns white here. */
const art = (name: "icon" | "logo") =>
	Buffer.from(
		readFileSync(
			path(`../../../packages/brand/status-board-${name}.svg`),
			"utf8",
		).replaceAll('fill="rgb(0,91,164)"', 'fill="#ffffff"'),
	);

mkdirSync(path("../images/store"), { recursive: true });
for (const { file, width, height, draw, fill, background } of images) {
	const canvas = sharp({
		create: {
			width,
			height,
			channels: 4,
			background: background ? BRAND : "#00000000",
		},
	});
	const layers = draw
		? [
				{
					input: await sharp(art(draw), { density: 600 })
						.resize({
							width: Math.round(width * fill),
							height: Math.round(height * fill),
							fit: "inside",
						})
						.png()
						.toBuffer(),
				},
			]
		: [];
	const picture = canvas.composite(layers);
	// The stores refuse pictures that could be see-through.
	if (background && !file.endsWith("play-icon.png")) picture.removeAlpha();
	await picture.png({ compressionLevel: 9 }).toFile(path(`../images/${file}`));
}
