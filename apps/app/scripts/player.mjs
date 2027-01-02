// Vercel serves files from the public folder, so the player goes in there.
import { cpSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = (relative) =>
	fileURLToPath(new URL(`../${relative}`, import.meta.url));
cpSync(path("../player/dist"), path("public/screen"), { recursive: true });
