import { execFileSync, spawn } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { parseEnv } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { parseAddress, portFor } from "./address.js";

// These run what npm would publish, with a stand-in for Docker that writes down
// what it was asked. CI also does a real installation.
const packageFolder = new URL("..", import.meta.url).pathname;
const url = "http://192.168.1.20:3210";
const secret = "an-older-secret-0123456789-0123456789";

let root: string;
let bin: string;
let work: string;
let docker: string;

beforeAll(() => {
	root = realpathSync(mkdtempSync(join(tmpdir(), "status-board-cli-")));
	execFileSync("npm", ["pack", "--silent", "--pack-destination", root], {
		cwd: packageFolder,
	});
	execFileSync("tar", ["-xzf", "status-board-0.0.0.tgz"], { cwd: root });
	bin = join(root, "package/bin/status-board.js");
}, 30_000);

afterAll(() => rmSync(root, { recursive: true, force: true }));

beforeEach(() => {
	work = mkdtempSync(join(root, "work-"));
	docker = join(work, "bin");
	mkdirSync(docker);
});

/** The words in `fails` are the start of the commands that don't work. */
function fakeDocker({ fails = "none", error = "", volume = "", app = "" }) {
	const file = join(docker, "docker");
	writeFileSync(
		file,
		`#!/bin/sh
echo "$* [$STATUS_BOARD_SECRET]" >> "${work}/docker.log"
case "$*" in
	"${fails}"*) echo "${error}" >&2; exit 1 ;;
	"volume ls"*) echo "${volume}" ;;
	"compose ps"*) echo "${app}" ;;
esac
`,
	);
	chmodSync(file, 0o755);
}

const asked = () => readFileSync(join(work, "docker.log"), "utf8");
const inFolder = (name: string) => join(work, "board", name);
const env = () => parseEnv(readFileSync(inFolder(".env"), "utf8"));

function run(...args: string[]) {
	return new Promise<{ code: number | null; text: string }>((resolve) => {
		const child = spawn(process.execPath, [bin, ...args], {
			cwd: work,
			env: { PATH: docker, STATUS_BOARD_SECRET: "from-the-shell" },
			stdio: ["ignore", "pipe", "pipe"],
		});
		let text = "";
		child.stdout.on("data", (data) => {
			text += data;
		});
		child.stderr.on("data", (data) => {
			text += data;
		});
		child.on("close", (code) => resolve({ code, text }));
	});
}

describe("a new installation", () => {
	it("writes the files, starts it and says where it is", async () => {
		fakeDocker({});
		const { code, text } = await run("--dir", "board", "--url", url);
		expect(code).toBe(0);
		expect(text).toContain(`running at ${url}`);
		expect(text).toContain(`Keep a copy of ${inFolder(".env")}`);
		expect(env()).toEqual({
			STATUS_BOARD_SECRET: expect.stringMatching(/^[A-Za-z0-9+/]{43}=$/),
			STATUS_BOARD_URL: url,
			STATUS_BOARD_PORT: "3210",
			STATUS_BOARD_VERSION: "0.0.0",
		});
		expect(text).not.toContain(env().STATUS_BOARD_SECRET);
		expect(statSync(inFolder(".env")).mode & 0o777).toBe(0o600);
		expect(readFileSync(inFolder("compose.yaml"), "utf8")).toBe(
			readFileSync(join(packageFolder, "../../compose.yaml"), "utf8"),
		);
		// A setting in the shell would win over the one in .env.
		expect(asked()).toContain("compose up --detach --no-build --wait");
		expect(asked()).not.toContain("from-the-shell");
	});

	it("makes another secret each time", async () => {
		fakeDocker({});
		await run("--dir", "board", "--url", url);
		const first = env().STATUS_BOARD_SECRET;
		rmSync(join(work, "board"), { recursive: true });
		await run("--dir", "board", "--url", url);
		expect(env().STATUS_BOARD_SECRET).not.toBe(first);
	});

	it("can only write the files, even without Docker", async () => {
		const { code, text } = await run(
			...["--dir", "board", "--url", "https://board.example.com"],
			...["--port", "8080", "--no-start"],
		);
		expect(code).toBe(0);
		expect(text).toContain("Nothing was started");
		expect(env()).toMatchObject({
			STATUS_BOARD_URL: "https://board.example.com",
			STATUS_BOARD_PORT: "8080",
		});
	});

	it("says what to do when it doesn't get healthy", async () => {
		fakeDocker({ fails: "compose up" });
		const { code, text } = await run("--dir", "board", "--url", url);
		expect(code).toBe(1);
		expect(text).toContain("docker compose logs app");
		expect(text).not.toContain("is running");
	});
});

describe("files that are already there", () => {
	it("stay the same when it runs again", async () => {
		fakeDocker({});
		await run("--dir", "board", "--url", url);
		const before = readFileSync(inFolder(".env"), "utf8");
		fakeDocker({ volume: "status-board_db", app: "abc" });
		const { code, text } = await run("--dir", "board", "--url", url);
		expect(code).toBe(0);
		expect(text).toContain("Kept the files");
		expect(readFileSync(inFolder(".env"), "utf8")).toBe(before);
	});

	it("keeps an .env from before, and adds the compose file", async () => {
		fakeDocker({ volume: "status-board_db" });
		mkdirSync(join(work, "board"));
		const before = `STATUS_BOARD_SECRET=${secret}\nSTATUS_BOARD_URL=${url}\nSTATUS_BOARD_PORT=3211\n`;
		writeFileSync(inFolder(".env"), before);
		const { code, text } = await run("--dir", "board");
		expect(code).toBe(0);
		expect(text).toContain("Wrote compose.yaml in");
		expect(text).toContain("asks for version latest");
		expect(text).not.toContain(secret);
		expect(readFileSync(inFolder(".env"), "utf8")).toBe(before);
	});

	it("won't take another address than the one in .env", async () => {
		fakeDocker({});
		await run("--dir", "board", "--url", url);
		const { code, text } = await run("--dir", "board", "--url", "http://other");
		expect(code).toBe(1);
		expect(text).toContain("has another address or port");
		expect(env().STATUS_BOARD_URL).toBe(url);
	});

	it.each([
		["compose.yaml", "services: {}", "for something else"],
		["docker-compose.yml", "services: {}", "for something else"],
		[".env", "PASSWORD=1", "has no STATUS_BOARD_SECRET"],
	])(
		"leaves a folder with someone else's %s alone",
		async (name, content, why) => {
			fakeDocker({});
			mkdirSync(join(work, "board"));
			writeFileSync(inFolder(name), content);
			const { code, text } = await run("--dir", "board", "--url", url);
			expect(code).toBe(1);
			expect(text).toContain(why);
			expect(readFileSync(inFolder(name), "utf8")).toBe(content);
			expect(asked()).not.toContain("compose up");
		},
	);

	it("won't replace an .env that went missing", async () => {
		fakeDocker({});
		await run("--dir", "board", "--url", url);
		rmSync(inFolder(".env"));
		const { code, text } = await run("--dir", "board", "--url", url);
		expect(code).toBe(1);
		expect(text).toContain("Put your copy of .env back");
		expect(existsSync(inFolder(".env"))).toBe(false);
	});

	it("won't make a new secret for a database that exists", async () => {
		fakeDocker({ volume: "status-board_db" });
		const { code, text } = await run("--dir", "board", "--url", url);
		expect(code).toBe(1);
		expect(text).toContain("already has a Status Board database");
		expect(existsSync(join(work, "board"))).toBe(false);
	});
});

describe("before it starts", () => {
	it.each([
		["compose version", "", "Docker Compose isn't"],
		["version", "Cannot connect", "Docker isn't running"],
		["version", "permission denied", "aren't allowed to use Docker"],
	])("needs docker %s to work (%s)", async (fails, error, why) => {
		fakeDocker({ fails, error });
		const { code, text } = await run("--dir", "board", "--url", url);
		expect(code).toBe(1);
		expect(text).toContain(why);
		expect(existsSync(join(work, "board"))).toBe(false);
	});

	it("needs Docker", async () => {
		const { code, text } = await run("--dir", "board", "--url", url);
		expect(code).toBe(1);
		expect(text).toContain("Docker isn't installed");
		expect(existsSync(join(work, "board"))).toBe(false);
	});

	it("needs a free port", async () => {
		fakeDocker({});
		const server = createServer();
		await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
		const { port } = server.address() as { port: number };
		const { code, text } = await run(
			...["--dir", "board", "--url", `http://localhost:${port}`],
		);
		server.close();
		expect(code).toBe(1);
		expect(text).toContain(`already uses port ${port}`);
		expect(existsSync(join(work, "board"))).toBe(false);
	});

	it.each([
		[["--dir", "board"], "Add --url"],
		[["--url", "192.168.1.20:3000"], "http:// or https://"],
		[["--url", url, "--port", "0"], "isn't a port"],
		[["--nope"], "Unknown option '--nope'"],
		[["start"], "Unexpected argument 'start'"],
	])("explains what is wrong with %j", async (args, why) => {
		fakeDocker({});
		const { code, text } = await run(...args);
		expect(code).toBe(1);
		expect(text).toContain(why);
	});
});

it("asks for the folder and the address, and again after a wrong one", async () => {
	const { main } = await import(join(root, "package/src/main.js"));
	const input = new PassThrough();
	const output = new PassThrough();
	const answers = [join(work, "board"), "nonsense", url];
	let text = "";
	output.on("data", (data) => {
		text += data;
		if (String(data).endsWith("): ")) input.write(`${answers.shift()}\n`);
	});
	const code = await main(["--no-start"], { input, output, canAsk: true });
	expect(code).toBe(0);
	expect(answers).toEqual([]);
	expect(text).toContain("has to start with http:// or https://");
	expect(env().STATUS_BOARD_URL).toBe(url);
});

describe("the address", () => {
	it.each([
		["http://192.168.1.20:3000", "http://192.168.1.20:3000", 3000],
		[" HTTP://Board.local/ ", "http://board.local", 80],
		["https://board.example.com", "https://board.example.com", 3000],
		["https://board.example.com:8443", "https://board.example.com:8443", 3000],
		["http://[fd00::1]:3000", "http://[fd00::1]:3000", 3000],
	])("takes %s", (text, address, port) => {
		expect(parseAddress(text)).toBe(address);
		expect(portFor(address)).toBe(port);
	});

	it.each([
		"",
		"board.local",
		"localhost:3000",
		"ftp://board.local",
		"http://",
		"http://board.local:99999",
		"http://board.local/wall",
		"http://board.local?a=1",
		"http://me:password@board.local",
		"http://a$HOME.local",
		"http://board.local\nSTATUS_BOARD_OPEN_SIGN_UP=true",
		"http://0.0.0.0:3000",
	])("refuses %j", (text) => {
		expect(() => parseAddress(text)).toThrow();
	});
});
