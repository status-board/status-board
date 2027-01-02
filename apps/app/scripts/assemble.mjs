// Puts everything the server needs in .next/standalone, which can then be
// copied anywhere. Next.js leaves out static files, and the player is a build
// of its own.
import { cpSync, existsSync, readdirSync, symlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";

const path = (relative) =>
	fileURLToPath(new URL(`../${relative}`, import.meta.url));
const server = path(".next/standalone/apps/app");

if (!existsSync(path("../player/dist/index.html"))) {
	throw new Error("Build the player first: pnpm build, from the top folder.");
}
cpSync(path(".next/static"), `${server}/.next/static`, { recursive: true });
cpSync(path("../player/dist"), `${server}/public/screen`, { recursive: true });

// The command that resets a password runs next to the server.
for (const file of ["reset-link.ts", "reset-password.ts"]) {
	cpSync(path(`src/lib/auth/${file}`), `${server}/${file}`);
}
// Next.js gives the packages it keeps outside the bundle names of its own.
const pg = readdirSync(`${server}/.next/node_modules`).find((name) =>
	/^pg-[0-9a-f]+$/.test(name),
);
if (!pg) throw new Error("The build has no Postgres driver to share.");
symlinkSync(`../.next/node_modules/${pg}`, `${server}/node_modules/pg`);
