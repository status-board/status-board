// Starts the built app on a new, empty database, and removes the database after.
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

const admin = process.env.TEST_DATABASE_URL;
if (!admin) {
	throw new Error("Set TEST_DATABASE_URL to a Postgres server for tests.");
}

const name = `status_board_e2e_${process.pid}`;
async function run(sql: string) {
	const client = new Client({ connectionString: admin });
	await client.connect();
	await client.query(sql);
	await client.end();
}

const url = new URL(admin);
url.pathname = `/${name}`;
const env = {
	...process.env,
	DATABASE_URL: url.href,
	STATUS_BOARD_SECRET: "only-for-the-end-to-end-tests-0123456789",
	// The tests serve data from this computer.
	STATUS_BOARD_ALLOW_PRIVATE_NETWORK: "true",
	HOSTNAME: "127.0.0.1",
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
	execFileSync("pnpm", ["run", "db:migrate"], {
		cwd: path("../../../packages/server"),
		env,
		stdio: "inherit",
	});
	const server = spawn(
		process.execPath,
		[path("../.next/standalone/apps/app/server.js")],
		{ env, stdio: "inherit" },
	);
	server.on("exit", (code) => stop(code ?? 1));
	for (const signal of ["SIGTERM", "SIGINT"] as const) {
		process.on(signal, () => server.kill());
	}
} catch (error) {
	console.error(error);
	await stop(1);
}
