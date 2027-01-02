import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import {
	onlyHere,
	parseAddress,
	parsePort,
	portFor,
	suggestAddress,
} from "./address.js";
import {
	checkDocker,
	checkPort,
	hasDatabase,
	isRunning,
	start,
} from "./docker.js";
import { project, readFolder, writeFolder } from "./folder.js";
import { Stop } from "./stop.js";

/** @type {{ version: string }} */
const { version } = JSON.parse(
	readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

const docs = "https://github.com/status-board/status-board#run-it-yourself";

const help = `Sets up Status Board on this computer with Docker.

Usage: npx status-board [options]

  --dir <folder>   Where to put its two files, "status-board" unless you change it
  --url <address>  The address people and screens will open, such as
                   http://192.168.1.20:3000
  --port <number>  The port on this computer. Follows the address, or is 3000
                   for an https address, which needs a reverse proxy
  --no-start       Only write the files
  --version        Print the version
  --help           Print this

It asks for the folder and the address if you leave them out. Without a terminal
to ask in, --url is required. Files that are already there are never changed.
`;

/** @param {string[]} args */
function parseFlags(args) {
	try {
		return parseArgs({
			args,
			options: {
				dir: { type: "string" },
				url: { type: "string" },
				port: { type: "string" },
				"no-start": { type: "boolean" },
				version: { type: "boolean" },
				help: { type: "boolean", short: "h" },
			},
		}).values;
	} catch (error) {
		const [reason] = /** @type {Error} */ (error).message.split(". ");
		throw new Stop(`${reason}. Run npx status-board --help to see them all.`);
	}
}

/**
 * @typedef {object} Terminal
 * @property {NodeJS.ReadableStream} input
 * @property {NodeJS.WritableStream} output
 * @property {boolean} canAsk
 */

/**
 * Asks until the answer is right.
 * @template T
 * @param {Terminal} terminal
 * @param {string} question
 * @param {string} suggestion
 * @param {(answer: string) => T} parse
 * @returns {Promise<T>}
 */
async function ask({ input, output }, question, suggestion, parse) {
	const lines = createInterface({ input, output });
	// Ctrl+C and Ctrl+D close it without an answer.
	const closed = new Promise((_, reject) =>
		lines.once("close", () => reject(new Stop("\nStopped."))),
	);
	closed.catch(() => {});
	lines.once("SIGINT", () => lines.close());
	try {
		for (;;) {
			const answer = /** @type {string} */ (
				await Promise.race([
					lines.question(`${question} (${suggestion}): `),
					closed,
				])
			);
			try {
				return parse(answer.trim() || suggestion);
			} catch (error) {
				if (!(error instanceof Stop)) throw error;
				output.write(`${error.message}\n`);
			}
		}
	} finally {
		lines.close();
	}
}

/** @param {string} text */
function parseFolder(text) {
	return resolve(text.replace(/^~(?=$|[\\/])/, homedir()));
}

/**
 * @param {string[]} args
 * @param {Terminal} terminal
 */
async function install(args, terminal) {
	/** @param {string} text */
	const say = (text) => terminal.output.write(`${text}\n`);
	const flags = parseFlags(args);
	if (flags.help) return say(help.trimEnd());
	if (flags.version) return say(version);

	const starts = !flags["no-start"];
	let address = flags.url === undefined ? null : parseAddress(flags.url);
	let port = flags.port === undefined ? null : parsePort(flags.port);
	if (starts) checkDocker();

	let folder = parseFolder(flags.dir ?? "status-board");
	if (flags.dir === undefined && terminal.canAsk) {
		folder = await ask(terminal, "Folder", "status-board", parseFolder);
	}

	const kept = readFolder(folder);
	if (kept) {
		const keptAddress = kept.STATUS_BOARD_URL ?? "";
		const keptPort = Number(kept.STATUS_BOARD_PORT || 3000);
		if (
			(address && address !== URL.parse(keptAddress)?.origin) ||
			(port && port !== keptPort)
		) {
			throw new Stop(
				`${join(folder, ".env")} has another address or port, and this never changes it. Edit that file yourself, or leave out --url and --port.`,
			);
		}
		address = keptAddress;
		port = keptPort;
	} else {
		// The volume has the same name for every folder, so a new secret would meet
		// the tokens that an older one encrypted.
		if (hasDatabase(project)) {
			throw new Stop(
				`This computer already has a Status Board database, and only the .env it was made with can read all of it. Run this again with --dir and the folder that has that .env, or copy the file to ${folder} first.`,
			);
		}
		if (!address) {
			if (!terminal.canAsk) {
				throw new Stop(
					"Add --url with the address people and screens will open, such as --url http://192.168.1.20:3000.",
				);
			}
			address = await ask(
				terminal,
				"Address people and screens will open",
				suggestAddress(),
				parseAddress,
			);
		}
		port ??= portFor(address);
	}

	if (starts && !(kept && isRunning(folder))) await checkPort(port);

	const written = writeFolder(folder, kept ? null : { address, port, version });
	say(
		written.length > 0
			? `Wrote ${written.join(" and ")} in ${folder}.`
			: `Kept the files that are already in ${folder}.`,
	);
	if (kept && kept.STATUS_BOARD_VERSION !== version) {
		say(
			`Its .env asks for version ${kept.STATUS_BOARD_VERSION || "latest"}, not ${version}. To update, see ${docs}`,
		);
	}

	const keep = `Keep a copy of ${join(folder, ".env")} somewhere safe. Without the secret in it, saved tokens can't be read.`;
	if (!starts) {
		say(`
Nothing was started. To start it, run this in ${folder}:

  docker compose up --detach

It will be at ${address}. ${keep}`);
		return;
	}

	start(folder);
	say(`
Status Board is running at ${address}

1. Open it and make an account. The first one runs the server.
2. To show a dashboard, open ${address}/screen on a TV and type the code it shows under Screens.
3. ${keep}`);
	if (address.startsWith("https:")) {
		say(
			`\nFor the https address to work, point your reverse proxy at port ${port}.`,
		);
	}
	if (onlyHere(address)) {
		say(
			"\nOnly this computer can open that address. For other screens, change STATUS_BOARD_URL in .env, then start it again.",
		);
	}
	say(`
To stop it, run docker compose stop in ${folder}.
Updates, backups and settings: ${docs}`);
}

/**
 * @param {string[]} args
 * @param {Terminal} [terminal]
 * @returns {Promise<number>} The exit code.
 */
export async function main(
	args,
	terminal = {
		input: process.stdin,
		output: process.stdout,
		canAsk: process.stdin.isTTY && process.stdout.isTTY,
	},
) {
	try {
		await install(args, terminal);
		return 0;
	} catch (error) {
		const { code, message } = /** @type {NodeJS.ErrnoException} */ (error);
		// Errors with a code come from the system, such as a folder we may not write to.
		if (!(error instanceof Stop) && !code) throw error;
		console.error(message);
		return 1;
	}
}
