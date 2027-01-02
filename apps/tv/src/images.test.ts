import { dashboard } from "@status-board/schema";
import { expect, it } from "vitest";
import { secureImages } from "./images.ts";

it("only asks for images over plain HTTP on the local network", () => {
	const urls = [
		"http://example.com/cat.png",
		"http://10.0.0.1.example.com/cat.png",
		"http://192.168.1.20:3000/cat.png",
		"https://example.com/cat.png",
	];
	const widgets = urls.map((url, i) => ({
		id: `image-${i}`,
		type: "image",
		url,
		position: { x: i, y: 0, w: 1, h: 1 },
	}));
	const view = secureImages({
		offlineSince: undefined,
		screen: {
			state: "showing",
			screen: "Lobby",
			dashboard: dashboard.parse({
				formatVersion: 1,
				name: "Cats",
				grid: { columns: 4, rows: 1 },
				widgets,
			}),
			data: {},
			stale: {},
		},
	});
	if (view.screen?.state !== "showing") throw new Error("It shows nothing.");
	expect(
		view.screen.dashboard.widgets.map((w) => w.type === "image" && w.url),
	).toEqual([
		"https://example.com/cat.png",
		"https://10.0.0.1.example.com/cat.png",
		"http://192.168.1.20:3000/cat.png",
		"https://example.com/cat.png",
	]);
});
