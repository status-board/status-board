// Starts the development server with the settings in .env.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
// Variables that are already set win over the file.
if (existsSync(`${root}.env`)) process.loadEnvFile(`${root}.env`);
if (!process.env.DATABASE_URL) {
	console.error("There is no database yet. See Setup in README.md.");
	process.exit(1);
}

// Only this computer can reach it. Add --hostname 0.0.0.0 to try a real TV.
const next = spawn(
	"next",
	[
		"dev",
		"--port",
		"3002",
		"--hostname",
		"127.0.0.1",
		...process.argv.slice(2),
	],
	{ stdio: "inherit" },
);
for (const signal of ["SIGINT", "SIGTERM"]) {
	process.on(signal, () => next.kill(signal));
}
next.on("exit", (code) => process.exit(code ?? 0));
