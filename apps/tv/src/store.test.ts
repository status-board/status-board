import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { images } from "../scripts/sizes.mts";

const read = (path: string) =>
	readFileSync(join(import.meta.dirname, "..", path));

/** The size and whether it can be see-through, from the start of a PNG file. */
function png(path: string) {
	const file = read(path);
	const colorType = file.readUInt8(25);
	return {
		width: file.readUInt32BE(16),
		height: file.readUInt32BE(20),
		alpha: colorType === 4 || colorType === 6,
	};
}

it.each(images)("$file has the size that the store wants", (picture) => {
	const { width, height, alpha } = png(`images/${picture.file}`);
	expect([width, height]).toEqual([picture.width, picture.height]);
	// Google wants an icon with transparency, even if nothing in it is.
	const wanted = !picture.background || picture.file === "store/play-icon.png";
	expect(alpha).toBe(wanted);
});

it.each(["dashboard", "example", "code"])(
	"has a screenshot of the %s that the stores take",
	(name) => {
		expect(png(`images/store/screenshot-${name}.png`)).toEqual({
			width: 1920,
			height: 1080,
			alpha: false,
		});
	},
);

it("gives the app only pictures that exist", () => {
	const used = read("app.json")
		.toString()
		.match(/(?<=\.\/images\/)[^"]+/g);
	expect(used?.length).toBeGreaterThan(0);
	const known = images.map(({ file }) => file);
	expect(known).toEqual(expect.arrayContaining(used ?? []));
});

it("builds with the same tools on Expo's service as here", () => {
	const { node, pnpm } = JSON.parse(read("eas.json").toString()).build.base;
	const tools = read("../../.mise.toml").toString();
	expect(tools).toContain(`node = "${node}"`);
	expect(tools).toContain(`pnpm = "${pnpm}"`);
});
