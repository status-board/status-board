// Puts everything the server needs in .next/standalone, which can then be
// copied anywhere. Next.js leaves out static files, and the player is a build
// of its own.
import { cpSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = (relative) =>
	fileURLToPath(new URL(`../${relative}`, import.meta.url));
const server = path(".next/standalone/apps/app");

if (!existsSync(path("../player/dist/index.html"))) {
	throw new Error("Build the player first: pnpm build, from the top folder.");
}
cpSync(path(".next/static"), `${server}/.next/static`, { recursive: true });
cpSync(path("../player/dist"), `${server}/public/screen`, { recursive: true });
