import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import type { Source } from "@status-board/schema";
import { Client } from "pg";
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { isOurs, type Refreshed } from "./datasets.ts";
import { UserError } from "./errors.ts";
import { type Core, createCore, migrate } from "./index.ts";
import { createHealth, isStuck, type Refreshing } from "./refreshing.ts";

const ADMIN_URL =
	process.env.TEST_DATABASE_URL ??
	"postgres://postgres:postgres@127.0.0.1:5432/postgres";
const name = `sb_test_${randomUUID().replaceAll("-", "")}`;
const url = new URL(ADMIN_URL);
url.pathname = `/${name}`;

async function admin(sql: string) {
	const client = new Client({ connectionString: ADMIN_URL });
	await client.connect();
	await client.query(sql);
	await client.end();
}

const org = "team";
let core: Core;
/** The status that the test site answers with. */
let status: number;
const server = createServer((_, res) => {
	res.writeHead(status).end('{"n":1}');
});
const json = (path = "/"): Source => ({
	type: "json",
	url: `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`,
	mapping: { kind: "number", value: "n" },
});

beforeAll(async () => {
	await admin(`CREATE DATABASE ${name}`);
	await migrate({
		databaseUrl: url.href,
		migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)),
	});
	core = createCore({
		databaseUrl: url.href,
		secret: "a secret that is only used in these tests",
		allowPrivateNetwork: true,
	});
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
}, 60_000);

afterAll(async () => {
	server.close();
	await core?.close();
	await admin(`DROP DATABASE IF EXISTS ${name}`);
});

beforeEach(async () => {
	status = 200;
	await core.pool.query('DELETE FROM "Dataset"');
});

describe("telling our failures from a broken source", () => {
	const outcome = async () => {
		let found: Refreshed | undefined;
		await core.datasets.refreshNext((refreshed) => {
			found = refreshed;
		});
		return found?.outcome;
	};

	it("records a mistake of ours, and not a site that is down", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const secrets = { "X-Key": "abc" };
		const input = { name: "Orders", source: json("/?key=hunter2"), secrets };
		const id = await core.datasets.create(org, input);
		status = 500;
		expect(await outcome()).toBe("failed");
		expect(log).not.toHaveBeenCalled();

		await core.pool.query(
			`UPDATE "Dataset" SET secrets = 'x', "nextRefreshAt" = now()`,
		);
		expect(await outcome()).toBe("broken");
		const { rows } = await core.pool.query('SELECT error FROM "Dataset"');
		expect(rows).toEqual([{ error: "Something went wrong on our side." }]);
		expect(log).toHaveBeenCalledOnce();
		expect(log.mock.lastCall?.[0]).toContain(id);
		expect(log.mock.lastCall?.[0]).not.toMatch(/hunter2|abc/);
		log.mockRestore();
	});

	it("blames us when our code trips over a reply", () => {
		const unexpected = (cause: unknown) => new UserError("Odd.", { cause });
		const badAddress = (() => {
			try {
				return new URL("nowhere");
			} catch (error) {
				return error;
			}
		})();
		expect(isOurs(unexpected(new TypeError("no")))).toBe(true);
		expect(isOurs(new Error("no"))).toBe(true);
		expect(isOurs(unexpected(badAddress))).toBe(false);
		expect(isOurs(unexpected(new SyntaxError("no")))).toBe(false);
		expect(isOurs(new UserError("Down."))).toBe(false);
	});
});

describe("whether screens get their data", () => {
	const now = Date.now();
	const ago = (minutes: number) => new Date(now - minutes * 60_000);
	const fine: Refreshing = {
		screens: 1,
		datasets: 8,
		failing: 0,
		broken: 0,
		due: ago(0),
		tried: ago(0),
		triedBefore: null,
	};

	it.each<[string, Partial<Refreshing>, boolean]>([
		["all is well", {}, false],
		["the night is over", { due: ago(600), tried: ago(0) }, false],
		["nothing was tried", { due: ago(20), tried: ago(21) }, true],
		["nobody is looking", { screens: 0, due: ago(20), tried: ago(21) }, false],
		["it can't keep up", { due: ago(30), triedBefore: ago(11) }, true],
		["it kept up before", { due: ago(600), triedBefore: ago(599) }, false],
		["sources are down", { failing: 8 }, false],
		["one dataset is odd", { broken: 1 }, false],
		["we broke many", { broken: 2 }, true],
	])("knows when %s", (_, found, stuck) => {
		expect(isStuck({ ...fine, ...found }, now)).toBe(stuck);
	});

	it("finds out from the database", async () => {
		vi.stubEnv("VERCEL", "1");
		const log = vi.spyOn(console, "log").mockImplementation(() => {});
		const look = async () => {
			const ok = await createHealth(core.pool).refreshing();
			return { ok, ...JSON.parse(log.mock.lastCall?.[0]) };
		};
		const query = (sql: string) => core.pool.query(sql);
		await query('DELETE FROM "Screen"');
		expect(await look()).toMatchObject({ ok: true, screens: 0, datasets: 0 });

		await core.datasets.create(org, { name: "Orders", source: json() });
		await core.datasets.create(org, {
			name: "Plan",
			source: { type: "fixed", data: { kind: "number", value: 1 } },
		});
		await core.datasets.refreshNext();
		const token = await core.screens.addLink(org, {
			name: "Wall",
			dashboardId: null,
		});
		await core.screens.state(token);
		expect(await look()).toMatchObject({ ok: true, screens: 1, datasets: 1 });

		// A refresh that never ends looks as if it's due in a minute.
		await query(`UPDATE "Dataset" SET "valueAt" = now() - interval '20 min',
			"nextRefreshAt" = now() + interval '1 min' WHERE "nextRefreshAt" IS NOT NULL`);
		expect(await look()).toMatchObject({ ok: false, stuck: true });
		await query(`UPDATE "Screen" SET "lastSeenAt" = now() - interval '5 min'`);
		expect(await look()).toMatchObject({ ok: true, screens: 0 });
		await core.screens.state(token);

		// A source that is down is tried less often, and that isn't being late.
		status = 500;
		for (let failures = 1; failures <= 3; failures++) {
			await query(
				`UPDATE "Dataset" SET "nextRefreshAt" = now() WHERE "nextRefreshAt" IS NOT NULL`,
			);
			await core.datasets.refreshNext();
			expect(await look()).toMatchObject({ ok: true, failing: 1, broken: 0 });
		}
		await query(
			`UPDATE "Dataset" SET "nextRefreshAt" = now() - interval '11 min' WHERE "nextRefreshAt" IS NOT NULL`,
		);
		expect(await look()).toMatchObject({ ok: false });
		log.mockRestore();
		vi.unstubAllEnvs();
	});

	it("asks the database once for many questions", async () => {
		const query = vi.spyOn(core.pool, "query");
		const health = createHealth(core.pool);
		await Promise.all([health.refreshing(), health.refreshing()]);
		await health.refreshing();
		expect(query).toHaveBeenCalledOnce();
		query.mockRestore();
	});
});
