import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { Stop } from "./stop.js";

// Compose prefers these over the files in the folder, so they'd make it start
// something else than what the files say.
const env = Object.fromEntries(
	Object.entries(process.env).filter(
		([name]) =>
			!/^(STATUS_BOARD_|COMPOSE_(FILE|PROJECT_NAME|ENV_FILES)$)/.test(name),
	),
);

/**
 * @param {string[]} args
 * @param {string} [cwd]
 */
function docker(args, cwd) {
	const run = spawnSync("docker", args, { cwd, env, encoding: "utf8" });
	return {
		ok: run.status === 0,
		missing: run.error !== undefined,
		out: run.stdout?.trim() ?? "",
		err: run.stderr?.trim() ?? "",
	};
}

/** Stops unless Docker and Compose are here and running. */
export function checkDocker() {
	if (docker(["--version"]).missing) {
		throw new Stop(
			"Docker isn't installed. Get it from https://docs.docker.com/get-docker/, then run this again.",
		);
	}
	if (!docker(["compose", "version"]).ok) {
		throw new Stop(
			"Docker is here, but Docker Compose isn't. Get it from https://docs.docker.com/compose/install/, then run this again.",
		);
	}
	const server = docker(["version", "--format", "{{.Server.Version}}"]);
	if (server.ok) return;
	if (/permission denied/i.test(server.err)) {
		throw new Stop(
			"You aren't allowed to use Docker. See https://docs.docker.com/engine/install/linux-postinstall/, then run this again.",
		);
	}
	throw new Stop("Docker isn't running. Start it, then run this again.");
}

/**
 * Whether this computer already has a Status Board database, from any folder.
 * @param {string} project
 */
export function hasDatabase(project) {
	const label = `label=com.docker.compose.project=${project}`;
	return docker(["volume", "ls", "--quiet", "--filter", label]).out !== "";
}

/** @param {string} folder */
export function isRunning(folder) {
	return docker(["compose", "ps", "--quiet", "app"], folder).out !== "";
}

/** @param {number} port */
export async function checkPort(port) {
	// Some systems let a second program have the port on a different address.
	for (const host of ["::", "0.0.0.0", "127.0.0.1"]) {
		const code = await new Promise((resolve) => {
			const server = createServer();
			server.once("error", (/** @type {NodeJS.ErrnoException} */ error) =>
				resolve(error.code),
			);
			server.listen(port, host, () => server.close(() => resolve(null)));
		});
		// Anything else, such as a low port only Docker may use, is for Docker to say.
		if (code === "EADDRINUSE") {
			throw new Stop(
				`Something else already uses port ${port}. Stop it, or choose another port with --port.`,
			);
		}
	}
}

/**
 * Starts it and waits until it is healthy. Docker shows its own progress.
 * @param {string} folder
 */
export function start(folder) {
	const args = ["up", "--detach", "--no-build", "--wait"];
	const run = spawnSync(
		"docker",
		["compose", ...args, "--wait-timeout", "180"],
		{ cwd: folder, env, stdio: ["ignore", "inherit", "inherit"] },
	);
	if (run.status !== 0) {
		throw new Stop(
			`Status Board didn't start. To see why, run this in ${folder}:\n\n  docker compose logs app\n\nYour files are still there, and it is safe to run this again.`,
		);
	}
}
