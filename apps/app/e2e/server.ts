// Starts the built app on a new, empty database, and removes the database after.
import { execFileSync, spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { logOf } from "./log.ts";

const admin =
	process.env.TEST_DATABASE_URL ??
	"postgres://postgres:postgres@127.0.0.1:5432/postgres";

// The port tells a test which database belongs to its server.
const name = `status_board_e2e_${process.env.PORT}_${process.pid}`;
async function run(sql: string) {
	const client = new Client({ connectionString: admin });
	await client.connect();
	await client.query(sql);
	await client.end();
}

const url = new URL(admin);
url.pathname = `/${name}`;
const env: NodeJS.ProcessEnv = {
	...process.env,
	DATABASE_URL: url.href,
	// Migrations prefer this one, which could be a real database.
	DATABASE_URL_UNPOOLED: url.href,
	STATUS_BOARD_SECRET: "only-for-the-end-to-end-tests-0123456789",
	// The tests serve data from this computer.
	STATUS_BOARD_ALLOW_PRIVATE_NETWORK: "true",
	HOSTNAME: new URL(process.env.STATUS_BOARD_URL ?? "http://127.0.0.1")
		.hostname,
};
const path = (relative: string) =>
	fileURLToPath(new URL(relative, import.meta.url));

await run(`CREATE DATABASE ${name}`);
let stopping = false;
async function stop(code: number) {
	if (stopping) return;
	stopping = true;
	await run(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
	process.exit(code);
}

try {
	// On Vercel a deploy updates the database, not the server.
	if (env.VERCEL) {
		execFileSync(process.execPath, [path("../scripts/migrate.ts")], {
			env,
			stdio: "inherit",
		});
	}
	const server = spawn(
		process.execPath,
		[path("../.next/standalone/apps/app/server.js")],
		{ env, stdio: ["inherit", "pipe", "pipe"] },
	);
	const log = createWriteStream(logOf(Number(env.PORT)));
	for (const output of ["stdout", "stderr"] as const) {
		server[output].pipe(process[output]);
		server[output].pipe(log, { end: false });
	}
	server.on("exit", (code) => stop(code ?? 1));
	for (const signal of ["SIGTERM", "SIGINT"] as const) {
		process.on(signal, () => server.kill());
	}
} catch (error) {
	console.error(error);
	await stop(1);
}
