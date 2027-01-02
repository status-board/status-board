import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { Stop } from "./stop.js";

export const compose = readFileSync(
	new URL("../dist/compose.yaml", import.meta.url),
	"utf8",
);

/** @param {string} name */
function fromCompose(name) {
	const value = new RegExp(`^ *${name}: ([^:\\s]+)`, "m").exec(compose)?.[1];
	if (!value) throw new Error(`No ${name} in compose.yaml`);
	return value;
}

/** What Compose calls the containers and the volume, in whatever folder. */
export const project = fromCompose("name");
const image = fromCompose("image");

/**
 * Looks at what is in the folder already. Returns the settings in its .env, or
 * null if there is none. Stops if the files aren't ones we can work with.
 * @param {string} folder
 */
export function readFolder(folder) {
	const envPath = join(folder, ".env");
	const composePath = join(folder, "compose.yaml");
	const hasCompose = existsSync(composePath);
	const other = ["compose.yml", "docker-compose.yaml", "docker-compose.yml"];
	if (
		hasCompose
			? !readFileSync(composePath, "utf8").includes(image)
			: other.some((name) => existsSync(join(folder, name)))
	) {
		throw new Stop(
			`${folder} already has a compose file for something else. Choose another folder.`,
		);
	}
	if (!existsSync(envPath)) {
		if (hasCompose) {
			throw new Stop(
				`${folder} has a compose.yaml but no .env, which holds the secret that saved tokens need. Put your copy of .env back. If you never started Status Board here, delete compose.yaml instead.`,
			);
		}
		return null;
	}
	const env = parseEnv(readFileSync(envPath, "utf8"));
	for (const name of ["STATUS_BOARD_SECRET", "STATUS_BOARD_URL"]) {
		if (!env[name]) {
			throw new Stop(
				`${envPath} has no ${name}. Add it, or choose another folder.`,
			);
		}
	}
	return env;
}

/**
 * Writes the files that aren't there yet, and returns their names. "wx" makes
 * sure of that, even if one appeared just now.
 * @param {string} folder
 * @param {{ address: string, port: number, version: string } | null} settings
 *   null keeps the .env that is there.
 */
export function writeFolder(folder, settings) {
	const written = [];
	mkdirSync(folder, { recursive: true });
	if (settings) {
		const env = `# Keep a copy of this file somewhere safe. Without this secret, saved tokens can't be read.
STATUS_BOARD_SECRET=${randomBytes(32).toString("base64")}
# The address people and screens use.
STATUS_BOARD_URL=${settings.address}
# The port on this computer.
STATUS_BOARD_PORT=${settings.port}
STATUS_BOARD_VERSION=${settings.version}
`;
		writeFileSync(join(folder, ".env"), env, { flag: "wx", mode: 0o600 });
		written.push(".env");
	}
	const composePath = join(folder, "compose.yaml");
	if (!existsSync(composePath)) {
		writeFileSync(composePath, compose, { flag: "wx" });
		written.push("compose.yaml");
	}
	return written;
}
