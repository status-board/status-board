// Starts the built app on an Apple TV simulator and takes a picture of it.
// Fails if the app stops, or if the sample dashboard doesn't appear.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const APP = "ios/build/Build/Products/Release-appletvsimulator/StatusBoard.app";
const ID = "io.statusboard.tv";
/** The bars in the sample dashboard. Nothing else on an Apple TV has both colors. */
const BARS = ["#338ced", "#e76624"];
const PATIENCE = 90_000;
const PICTURE = "apple-tv.png";

const run = (command: string, ...args: string[]) =>
	execFileSync(command, args, {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "inherit"],
	}).trim();
const simctl = (...args: string[]) => run("xcrun", "simctl", ...args);

/** How much of the picture has this color, from 0 to 1. */
function share(bmp: Buffer, color: string): number {
	const start = bmp.readUInt32LE(10);
	const size = bmp.readUInt16LE(28) / 8;
	const wanted = Number.parseInt(color.slice(1), 16);
	let found = 0;
	for (let at = start; at + size <= bmp.length; at += size) {
		// Blue comes first. Screenshots can be a shade off.
		const near = [0, 8, 16].every(
			(bits, i) => Math.abs((bmp[at + i] ?? 0) - ((wanted >> bits) & 255)) <= 6,
		);
		if (near) found++;
	}
	return found / ((bmp.length - start) / size);
}

function isRunning(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}

// This one is 1920 x 1080. The 4K ones draw everything at twice the size.
const device = simctl("create", "Status Board", "Apple TV");
try {
	simctl("bootstatus", device, "-b");
	simctl("install", device, APP);
	// Prints "io.statusboard.tv: 1234".
	const pid = Number(simctl("launch", device, ID).split(": ")[1]);
	if (!pid) throw new Error("The app didn't start.");
	const until = Date.now() + PATIENCE;
	// Half a minute, because a new simulator first shows a hint on top of the app.
	for (let seen = 0; seen < 10; ) {
		await sleep(3000);
		simctl("io", device, "screenshot", PICTURE);
		if (!isRunning(pid)) throw new Error("The app stopped.");
		run("sips", "-s", "format", "bmp", PICTURE, "--out", `${PICTURE}.bmp`);
		const shares = BARS.map((c) => share(readFileSync(`${PICTURE}.bmp`), c));
		console.log(BARS.map((c, i) => `${c} ${shares[i]?.toFixed(4)}`).join(", "));
		seen = shares.every((s) => s > 0.005) ? seen + 1 : 0;
		if (!seen && Date.now() > until)
			throw new Error("The dashboard didn't appear.");
	}
	console.log(`The dashboard is on the screen. See ${PICTURE}`);
} finally {
	simctl("delete", device);
}
