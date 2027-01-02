import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { type Dashboard, dashboard, type Source } from "@status-board/schema";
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
import { createVault, newToken } from "./crypto.ts";
import { VERSIONS } from "./dashboards.ts";
import { nextWait, staleSince } from "./datasets.ts";
import {
	type Core,
	createCore,
	isTooMany,
	type Limits,
	migrate,
	startWorker,
} from "./index.ts";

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

const migrationsDir = fileURLToPath(new URL("../migrations", import.meta.url));
const MIGRATIONS = readdirSync(`${migrationsDir}/app`).length;
const update = () => migrate({ databaseUrl: url.href, migrationsDir });

const secret = "a secret that is only used in these tests";
let core: Core;
let org: string;
/** What the test site answers, and the headers it was last sent. */
let reply: () => { status?: number; body?: unknown; wait?: Promise<unknown> };
let sent: Record<string, unknown> = {};
let site: string;
const server = createServer(async (req, res) => {
	sent = req.headers;
	const { status = 200, body, wait } = reply();
	await wait;
	res.writeHead(status).end(JSON.stringify(body));
});

beforeAll(async () => {
	await admin(`CREATE DATABASE ${name}`);
	// As when two servers start together.
	const applied = await Promise.all([update(), update()]);
	expect(applied.toSorted()).toEqual([0, MIGRATIONS]);
	core = createCore({
		databaseUrl: url.href,
		secret,
		allowPrivateNetwork: true,
	});
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
	site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 60_000);

afterAll(async () => {
	server.close();
	await core?.close();
	await admin(`DROP DATABASE IF EXISTS ${name}`);
});

beforeEach(async () => {
	org = randomUUID();
	reply = () => ({ body: { n: 1 } });
	// Leftovers from another test would be refreshed first.
	await core.pool.query('DELETE FROM "Dataset"');
});

const board = (...widgets: unknown[]): Dashboard =>
	dashboard.parse({
		formatVersion: 1,
		name: "Team",
		grid: { columns: 4, rows: 2 },
		widgets,
	});
const numberWidget = (datasetId?: string) => ({
	id: "a",
	type: "number",
	...(datasetId && { datasetId }),
	position: { x: 0, y: 0, w: 1, h: 1 },
});
const json = (path = "/"): Source => ({
	type: "json",
	url: site + path,
	mapping: { kind: "number", value: "n" },
});
const fixed = (value: number): Source => ({
	type: "fixed",
	data: { kind: "number", value },
});
const row = async (id: string) =>
	(await core.pool.query('SELECT * FROM "Dataset" WHERE id = $1', [id]))
		.rows[0];

describe("dashboards", () => {
	it("saves, and refuses a save based on an older copy", async () => {
		const id = await core.dashboards.create(org, board());
		const next = await core.dashboards.save(org, id, 1, {
			...board(),
			name: "Ops",
		});
		expect(next).toBe(2);
		await expect(core.dashboards.save(org, id, 1, board())).rejects.toThrow(
			"Someone else changed this dashboard",
		);
		expect(await core.dashboards.get(org, id)).toMatchObject({
			draft: { name: "Ops" },
			revision: 2,
			published: null,
		});
	});

	it("keeps what is on the screens until the next publish", async () => {
		const id = await core.dashboards.create(org, board());
		await core.dashboards.publish(org, id, 1, "user");
		await core.dashboards.save(org, id, 1, { ...board(), name: "Draft" });
		expect(await core.dashboards.published(org, id)).toMatchObject({
			name: "Team",
		});
		expect((await core.dashboards.get(org, id))?.published).toMatchObject({
			number: 1,
			current: false,
		});
		await core.dashboards.publish(org, id, 2, "user");
		expect((await core.dashboards.get(org, id))?.published).toMatchObject({
			number: 2,
			current: true,
		});
	});

	it("numbers versions that are published at the same moment", async () => {
		const id = await core.dashboards.create(org, board());
		const numbers = await Promise.all(
			[1, 2, 3, 4].map(() => core.dashboards.publish(org, id, 1, "user")),
		);
		expect(numbers.sort()).toEqual([1, 2, 3, 4]);
	});

	it("doesn't publish unfinished widgets", async () => {
		const id = await core.dashboards.create(org, board(numberWidget()));
		await expect(core.dashboards.publish(org, id, 1, "user")).rejects.toThrow(
			"aren't finished",
		);
	});

	it("hides dashboards from other organizations", async () => {
		const id = await core.dashboards.create(org, board());
		await core.dashboards.publish(org, id, 1, "user");
		const other = randomUUID();
		expect(await core.dashboards.list(other)).toEqual([]);
		expect(await core.dashboards.get(other, id)).toBeNull();
		expect(await core.dashboards.published(other, id)).toBeNull();
		await expect(core.dashboards.save(other, id, 1, board())).rejects.toThrow(
			"no longer exists",
		);
		await expect(core.dashboards.publish(other, id, 1, "user")).rejects.toThrow(
			"no longer exists",
		);
		await core.dashboards.remove(other, id);
		expect(await core.dashboards.get(org, id)).not.toBeNull();
	});
});

describe("earlier versions", () => {
	const named = (name: string) => ({ ...board(), name });
	/** A dashboard with a version for each name. The last one is the draft too. */
	async function history(...names: string[]) {
		const id = await core.dashboards.create(org, board());
		let revision = 1;
		for (const name of names) {
			revision = await core.dashboards.save(org, id, revision, named(name));
			await core.dashboards.publish(org, id, revision, `by ${name}`);
		}
		return { id, revision };
	}
	const numbers = async (id: string, before?: number) =>
		(await core.dashboards.versions(org, id, before)).versions.map(
			(v) => v.number,
		);

	it("lists who published what and when, a part at a time", async () => {
		const { id } = await history("One", "Two");
		expect(await core.dashboards.versions(org, id)).toEqual({
			versions: [
				{ number: 2, at: expect.any(Date), publishedBy: "by Two" },
				{ number: 1, at: expect.any(Date), publishedBy: "by One" },
			],
			more: false,
		});
		await core.pool.query(
			`INSERT INTO "DashboardVersion" ("id", "dashboardId", "number", "content", "publishedBy")
			 SELECT gen_random_uuid(), "dashboardId", n, "content", 'user'
			 FROM "DashboardVersion", generate_series(3, $2::int) AS n
			 WHERE "dashboardId" = $1 AND "number" = 1`,
			[id, VERSIONS + 1],
		);
		expect(await numbers(id)).toHaveLength(VERSIONS);
		expect((await core.dashboards.versions(org, id)).more).toBe(true);
		expect(await numbers(id, 2)).toEqual([1]);
		expect((await core.dashboards.versions(org, id, 2)).more).toBe(false);
	});

	it("brings one back as a new version, and the draft with it", async () => {
		const { id, revision } = await history("Good", "Broken");
		expect(await core.dashboards.restore(org, id, revision, 1, "ada")).toEqual({
			number: 3,
			revision: revision + 1,
			draftKept: false,
		});
		expect(await core.dashboards.published(org, id)).toMatchObject({
			name: "Good",
		});
		expect(await core.dashboards.get(org, id)).toMatchObject({
			draft: { name: "Good" },
			revision: revision + 1,
			published: { number: 3, current: true },
		});
		expect(await core.dashboards.list(org)).toMatchObject([{ name: "Good" }]);
		// The ones before it stay as they were.
		expect(await numbers(id)).toEqual([3, 2, 1]);
		expect((await core.dashboards.version(org, id, 2)).content.name).toBe(
			"Broken",
		);
		expect(
			(await core.dashboards.versions(org, id)).versions[0]?.publishedBy,
		).toBe("ada");
	});

	it("keeps changes that were never published", async () => {
		const { id, revision } = await history("Good", "Broken");
		const next = await core.dashboards.save(org, id, revision, named("Mine"));
		expect(await core.dashboards.restore(org, id, next, 1, "user")).toEqual({
			number: 3,
			revision: next,
			draftKept: true,
		});
		expect(await core.dashboards.published(org, id)).toMatchObject({
			name: "Good",
		});
		expect(await core.dashboards.get(org, id)).toMatchObject({
			draft: { name: "Mine" },
			published: { current: false },
		});
	});

	it("has nothing to keep when the draft is the same as that version", async () => {
		const { id, revision } = await history("Good", "Broken");
		const next = await core.dashboards.save(org, id, revision, named("Good"));
		expect(
			await core.dashboards.restore(org, id, next, 1, "user"),
		).toMatchObject({ draftKept: false });
		expect((await core.dashboards.get(org, id))?.published?.current).toBe(true);
	});

	it("refuses after someone else's change, and versions that don't exist", async () => {
		const { id, revision } = await history("One", "Two");
		await core.dashboards.save(org, id, revision, named("Theirs"));
		await expect(
			core.dashboards.restore(org, id, revision, 1, "user"),
		).rejects.toThrow("Someone else changed this dashboard");
		for (const attempt of [
			() => core.dashboards.restore(org, id, revision + 1, 9, "user"),
			() => core.dashboards.version(org, id, 9),
		]) {
			await expect(attempt()).rejects.toThrow("That version no longer exists");
		}
		expect(await numbers(id)).toEqual([2, 1]);
	});

	it("fills in settings that are newer than the version", async () => {
		const { id, revision } = await history("Old", "New");
		const saved = async () =>
			(
				await core.pool.query(
					`SELECT "content" FROM "DashboardVersion" WHERE "dashboardId" = $1 AND "number" = 1`,
					[id],
				)
			).rows[0].content;
		await core.pool.query(
			`UPDATE "DashboardVersion" SET "content" = "content" - 'showName' - 'theme'
			 WHERE "dashboardId" = $1 AND "number" = 1`,
			[id],
		);
		const old = await saved();
		expect(old).not.toHaveProperty("theme");
		expect((await core.dashboards.version(org, id, 1)).content).toEqual(
			named("Old"),
		);
		await core.dashboards.restore(org, id, revision, 1, "user");
		expect(await core.dashboards.published(org, id)).toEqual(named("Old"));
		expect(await saved()).toEqual(old);
	});

	it("brings back a version whose data was deleted, and says so", async () => {
		const datasetId = await core.datasets.create(org, {
			name: "A",
			source: fixed(1),
		});
		const id = await core.dashboards.create(
			org,
			board(numberWidget(datasetId)),
		);
		await core.dashboards.publish(org, id, 1, "user");
		expect(await core.dashboards.version(org, id, 1)).toMatchObject({
			withoutData: 0,
		});
		await core.dashboards.save(org, id, 1, board());
		await core.dashboards.publish(org, id, 2, "user");
		await core.datasets.remove(org, datasetId);

		expect(await core.dashboards.version(org, id, 1)).toMatchObject({
			withoutData: 1,
		});
		await core.dashboards.restore(org, id, 2, 1, "user");
		const token = await core.screens.addLink(org, {
			name: "Lobby",
			dashboardId: id,
		});
		expect(await core.screens.state(token)).toMatchObject({
			state: "showing",
			dashboard: { widgets: [{ id: "a" }] },
			data: {},
		});
	});

	it("hides versions from other organizations", async () => {
		const { id, revision } = await history("One", "Two");
		const other = randomUUID();
		for (const attempt of [
			() => core.dashboards.versions(other, id),
			() => core.dashboards.version(other, id, 1),
			() => core.dashboards.restore(other, id, revision, 1, "eve"),
		]) {
			await expect(attempt()).rejects.toThrow(
				"That dashboard no longer exists",
			);
		}
		// Nor can a version be reached through a dashboard of their own.
		const theirs = await core.dashboards.create(other, board());
		await expect(
			core.dashboards.restore(other, theirs, 1, 2, "eve"),
		).rejects.toThrow("That version no longer exists");
		expect(await numbers(id)).toEqual([2, 1]);
	});
});

describe("datasets", () => {
	it("fetches on time and keeps the last value when the source breaks", async () => {
		const id = await core.datasets.create(org, {
			name: "Orders",
			source: json(),
		});
		expect(await core.datasets.refreshNext()).toBe(true);
		expect(await core.datasets.get(org, id)).toMatchObject({
			value: { kind: "number", value: 1 },
			error: undefined,
		});
		expect(await core.datasets.refreshNext()).toBe(false);

		reply = () => ({ status: 500 });
		await core.pool.query(
			'UPDATE "Dataset" SET "nextRefreshAt" = now() - interval \'1 second\'',
		);
		await core.datasets.refreshNext();
		expect(await core.datasets.get(org, id)).toMatchObject({
			value: { value: 1 },
			error: "The site answered with an error (500).",
		});
		expect((await row(id)).failures).toBe(1);
	});

	it("gives each due dataset to one worker only", async () => {
		let asked = 0;
		reply = () => {
			asked++;
			return { body: { n: 1 } };
		};
		for (let i = 0; i < 12; i++) {
			await core.datasets.create(org, { name: `D${i}`, source: json() });
		}
		const workers = [1, 2, 3].map(() =>
			startWorker(core.datasets, { lanes: 3, idle: 10 }),
		);
		await vi.waitFor(async () => {
			const all = await core.datasets.list(org);
			expect(all.every((d) => d.value)).toBe(true);
		});
		await Promise.all(workers.map((stop) => stop()));
		expect(asked).toBe(12);
	});

	it("drops an answer that arrives after the source was changed", async () => {
		let release = () => {};
		const wait = new Promise<void>((done) => {
			release = done;
		});
		let asked = () => {};
		const started = new Promise<void>((done) => {
			asked = done;
		});
		reply = () => {
			asked();
			return { body: { n: 1 }, wait };
		};
		const id = await core.datasets.create(org, { name: "A", source: json() });
		const refreshing = core.datasets.refreshNext();
		await started;
		await core.datasets.update(org, id, { name: "A", source: fixed(99) });
		release();
		await refreshing;
		expect((await core.datasets.get(org, id))?.value).toMatchObject({
			value: 99,
		});
		expect((await row(id)).nextRefreshAt).toBeNull();
	});

	it("encrypts secrets, sends them, and never gives them back", async () => {
		const id = await core.datasets.create(org, {
			name: "A",
			source: json(),
			secrets: { "X-Key": "hunter2" },
		});
		expect(JSON.stringify(await row(id))).not.toContain("hunter2");
		const seen = await core.datasets.get(org, id);
		expect(JSON.stringify(seen)).not.toContain("hunter2");
		expect(seen?.secretNames).toEqual(["X-Key"]);
		await core.datasets.refreshNext();
		expect(sent["x-key"]).toBe("hunter2");
	});

	it("doesn't send saved secrets to another site", async () => {
		const id = await core.datasets.create(org, {
			name: "A",
			source: json(),
			secrets: { "X-Key": "hunter2" },
		});
		sent = {};
		const elsewhere = {
			...json(),
			url: site.replace("127.0.0.1", "localhost"),
		} as Extract<Source, { type: "json" }>;
		for (const attempt of [
			() => core.datasets.tryOut(org, { source: elsewhere }, id),
			() => core.datasets.look(org, { url: elsewhere.url }, id),
			() => core.datasets.update(org, id, { name: "A", source: elsewhere }),
		]) {
			await expect(attempt()).rejects.toThrow("enter the headers again");
		}
		expect(sent).toEqual({});
		// Another path on the same site is fine.
		await core.datasets.tryOut(org, { source: json("/other") }, id);
		expect(sent["x-key"]).toBe("hunter2");
	});

	it("keeps the value when only the name changes", async () => {
		const id = await core.datasets.create(org, { name: "A", source: json() });
		await core.datasets.refreshNext();
		await core.datasets.update(org, id, { name: "B", source: json() });
		expect(await core.datasets.get(org, id)).toMatchObject({
			name: "B",
			value: { value: 1 },
		});
	});

	it("takes pushed data of the right kind with the newest token only", async () => {
		const id = await core.datasets.create(org, {
			name: "A",
			source: { type: "push", kind: "number" },
		});
		const old = await core.datasets.createPushToken(org, id);
		const token = await core.datasets.createPushToken(org, id);
		expect(await core.datasets.push(old, { value: 1 })).toBe(false);
		expect(await core.datasets.push(token, { value: 5 })).toBe(true);
		expect((await core.datasets.get(org, id))?.value).toEqual({
			kind: "number",
			value: 5,
		});
		for (const [body, message] of [
			[{ value: "5" }, "value: "],
			[{ kind: "table", columns: ["A"], rows: [] }, 'of the kind "number"'],
			[[1], "JSON object"],
		] as const) {
			await expect(core.datasets.push(token, body)).rejects.toThrow(message);
		}
	});

	it("can't be deleted while a screen still draws it", async () => {
		const id = await core.datasets.create(org, { name: "A", source: fixed(1) });
		const boardId = await core.dashboards.create(org, board(numberWidget(id)));
		await core.dashboards.publish(org, boardId, 1, "user");
		await core.dashboards.save(org, boardId, 1, board());
		await expect(core.datasets.remove(org, id)).rejects.toThrow(
			"Team still uses this data",
		);
		await core.dashboards.publish(org, boardId, 2, "user");
		await core.datasets.remove(org, id);
		expect(await core.datasets.get(org, id)).toBeNull();
	});

	it("hides datasets from other organizations", async () => {
		const id = await core.datasets.create(org, { name: "A", source: fixed(1) });
		const other = randomUUID();
		expect(await core.datasets.get(other, id)).toBeNull();
		expect(await core.datasets.values(other, [id])).toEqual({
			data: {},
			stale: {},
		});
		await expect(
			core.datasets.update(other, id, { name: "B", source: fixed(2) }),
		).rejects.toThrow("no longer exists");
		await expect(core.datasets.createPushToken(other, id)).rejects.toThrow(
			"no longer exists",
		);
		await core.datasets.remove(other, id);
		expect((await core.datasets.get(org, id))?.name).toBe("A");
	});

	it("waits longer after each failure, up to an hour", () => {
		expect([0, 1, 2, 9].map((f) => nextWait(60, f) / 1000)).toEqual([
			60, 120, 240, 3600,
		]);
		expect(nextWait(21_600, 3)).toBe(21_600_000);
	});

	it("calls fetched data stale after two missed refreshes", () => {
		const at = new Date(0);
		expect(staleSince("json", 300, at, 600_000)).toBeUndefined();
		expect(staleSince("json", 300, at, 700_000)).toBe(at);
		expect(staleSince("fixed", 300, at, 9e9)).toBeUndefined();
	});
});

describe("screens", () => {
	it("goes from a code to a live dashboard, and back after removal", async () => {
		const token = newToken();
		const first = await core.screens.state(token);
		if (first.state !== "pairing") throw new Error("Expected a code");
		expect(first.code).toMatch(/^[A-Z2-9]{6}$/);
		expect(await core.screens.state(token)).toEqual(first);

		const datasetId = await core.datasets.create(org, {
			name: "A",
			source: fixed(7),
		});
		const dashboardId = await core.dashboards.create(
			org,
			board(numberWidget(datasetId)),
		);
		// People add spaces and use small letters.
		const code =
			`${first.code.slice(0, 3)} ${first.code.slice(3)}`.toLowerCase();
		const id = await core.screens.add(org, {
			code,
			name: "Lobby",
			dashboardId,
		});
		expect(await core.screens.state(token)).toEqual({
			state: "empty",
			screen: "Lobby",
		});
		await core.dashboards.publish(org, dashboardId, 1, "user");
		expect(await core.screens.state(token)).toMatchObject({
			state: "showing",
			dashboard: { name: "Team" },
			data: { [datasetId]: { value: 7 } },
			stale: {},
		});
		expect(await core.screens.list(org)).toMatchObject([
			{ name: "Lobby", online: true },
		]);

		await expect(
			core.screens.add(org, { code, name: "Copy", dashboardId }),
		).rejects.toThrow("No screen is showing that code");
		await core.screens.remove(org, id);
		expect((await core.screens.state(token)).state).toBe("pairing");
	});

	it("refuses an expired code and gives the screen a new one", async () => {
		const token = newToken();
		const first = await core.screens.state(token);
		if (first.state !== "pairing") throw new Error("Expected a code");
		await core.pool.query(
			`UPDATE "Pairing" SET "expiresAt" = now() - interval '1 second'`,
		);
		await expect(
			core.screens.add(org, {
				code: first.code,
				name: "Lobby",
				dashboardId: null,
			}),
		).rejects.toThrow("No screen is showing that code");
		expect(await core.screens.state(token)).not.toEqual(first);
	});

	it("gives one address a limited number of codes at a time", async () => {
		const tokens = Array.from({ length: 30 }, newToken);
		for (const token of tokens) {
			expect(await core.screens.state(token, "1.2.3.4")).toMatchObject({
				state: "pairing",
			});
		}
		const late = newToken();
		expect(await core.screens.state(late, "1.2.3.4")).toEqual({
			state: "busy",
		});
		// The ones that are waiting already keep their code.
		expect(await core.screens.state(tokens[0] ?? "", "1.2.3.4")).toMatchObject({
			state: "pairing",
		});
		expect(await core.screens.state(newToken(), "1.2.3.5")).toMatchObject({
			state: "pairing",
		});
		await core.pool.query(
			`UPDATE "Pairing" SET "expiresAt" = now() - interval '1 second' WHERE "address" = '1.2.3.4'`,
		);
		expect(await core.screens.state(late, "1.2.3.4")).toMatchObject({
			state: "pairing",
		});
	});

	it("stops giving out codes when there are far too many, but screens keep working", async () => {
		const added = await core.screens.addLink(org, {
			name: "Lobby",
			dashboardId: null,
		});
		await core.pool.query(
			`INSERT INTO "Pairing" ("code", "tokenHash", "address", "expiresAt")
			 SELECT 'flood' || n, 'flood' || n, 'flood' || n, now() + interval '1 minute'
			 FROM generate_series(1, 10000) AS n`,
		);
		try {
			expect(await core.screens.state(newToken(), "1.2.3.6")).toEqual({
				state: "busy",
			});
			expect(await core.screens.state(added, "1.2.3.6")).toMatchObject({
				state: "empty",
			});
		} finally {
			await core.pool.query(`DELETE FROM "Pairing" WHERE "code" LIKE 'flood%'`);
		}
	});

	it("can't show a dashboard of another organization", async () => {
		const dashboardId = await core.dashboards.create(randomUUID(), board());
		await expect(
			core.screens.addLink(org, { name: "Lobby", dashboardId }),
		).rejects.toThrow("no longer exists");
	});

	it("never shows another organization's data, even if a dashboard names it", async () => {
		const theirs = await core.datasets.create(randomUUID(), {
			name: "Secret",
			source: fixed(1),
		});
		const dashboardId = await core.dashboards.create(
			org,
			board(numberWidget(theirs)),
		);
		await core.dashboards.publish(org, dashboardId, 1, "user");
		const token = await core.screens.addLink(org, {
			name: "Lobby",
			dashboardId,
		});
		expect(await core.screens.state(token)).toMatchObject({ data: {} });
	});

	it("stays when its dashboard is deleted", async () => {
		const dashboardId = await core.dashboards.create(org, board());
		await core.screens.addLink(org, { name: "Lobby", dashboardId });
		await core.dashboards.remove(org, dashboardId);
		expect(await core.screens.list(org)).toMatchObject([
			{ name: "Lobby", dashboardId: undefined },
		]);
	});
});

describe("limits", () => {
	const limits: Limits = {
		dashboards: 3,
		datasets: 3,
		screens: 3,
		refreshSeconds: 60,
		pushesPerMinute: 3,
	};
	/** Two servers with limits. `core` has none, as on a server of your own. */
	let servers: [Core, Core];
	let limited: Core;

	beforeAll(() => {
		const start = () => createCore({ databaseUrl: url.href, secret, limits });
		servers = [start(), start()];
		limited = servers[0];
	});
	afterAll(() => Promise.all(servers.map((s) => s.close())));

	async function pairingCode() {
		const state = await core.screens.state(newToken());
		if (state.state !== "pairing") throw new Error("Expected a code");
		return state.code;
	}
	const lobby = { name: "Lobby", dashboardId: null };
	const add = {
		dashboards: (to: Core, team: string) => to.dashboards.create(team, board()),
		datasets: (to: Core, team: string) =>
			to.datasets.create(team, { name: "A", source: fixed(1) }),
		screens: (to: Core, team: string) => to.screens.addLink(team, lobby),
	};
	const KINDS = ["dashboards", "datasets", "screens"] as const;

	/** How many of these worked, and the errors of the others. */
	async function settle(work: Promise<unknown>[]) {
		const results = await Promise.allSettled(work);
		const errors = results.flatMap((r) =>
			r.status === "rejected" ? [r.reason] : [],
		);
		return { worked: results.length - errors.length, errors };
	}

	it.each(KINDS)(
		"stops simultaneous requests at the limit of %s",
		async (kind) => {
			const { worked, errors } = await settle(
				Array.from({ length: 12 }, (_, i) =>
					add[kind](servers[i % 2] as Core, org),
				),
			);
			expect(worked).toBe(3);
			for (const error of errors) {
				expect(error.message).toMatch(`room for 3 ${kind} per team`);
			}
			expect(await limited[kind].list(org)).toHaveLength(3);
			expect(await limited.limits.usage(org, kind)).toMatchObject({
				used: 3,
				limit: 3,
				full: expect.stringContaining("to add another"),
			});
			// Another team has its own.
			await add[kind](limited, randomUUID());
		},
	);

	it("counts screens that are added by code and by link together", async () => {
		const codes = await Promise.all([1, 2, 3, 4].map(pairingCode));
		const { worked } = await settle([
			...codes.map((code) => limited.screens.add(org, { ...lobby, code })),
			...codes.map(() => limited.screens.addLink(org, lobby)),
		]);
		expect(worked).toBe(3);
	});

	it("leaves the code working when there is no room, and has room after a removal", async () => {
		for (let i = 0; i < 3; i++) await add.screens(limited, org);
		const code = await pairingCode();
		const adding = () => limited.screens.add(org, { ...lobby, code });
		await expect(adding()).rejects.toThrow("Remove one");
		const [first] = await limited.screens.list(org);
		await limited.screens.remove(org, first?.id ?? "");
		await adding();
		expect(await limited.limits.usage(org, "screens")).toMatchObject({
			used: 3,
		});
	});

	it("keeps everything of a team that is over its limits", async () => {
		const datasetId = await core.datasets.create(org, {
			name: "A",
			source: fixed(7),
		});
		const dashboardId = await core.dashboards.create(
			org,
			board(numberWidget(datasetId)),
		);
		const screen = { name: "Lobby", dashboardId };
		const token = await core.screens.addLink(org, screen);
		for (const kind of KINDS) {
			for (let i = 0; i < 4; i++) await add[kind](core, org);
			await expect(add[kind](limited, org)).rejects.toThrow("room for 3");
			expect(await limited[kind].list(org)).toHaveLength(5);
			expect(await limited.limits.usage(org, kind)).toMatchObject({ used: 5 });
		}
		await limited.dashboards.publish(org, dashboardId, 1, "user");
		await limited.dashboards.save(org, dashboardId, 1, board());
		await limited.datasets.update(org, datasetId, {
			name: "A",
			source: fixed(8),
		});
		const [first] = await limited.screens.list(org);
		await limited.screens.update(org, first?.id ?? "", {
			...screen,
			name: "Hall",
		});
		expect(await limited.screens.state(token)).toMatchObject({
			state: "showing",
			screen: "Hall",
			data: { [datasetId]: { value: 8 } },
		});
	});

	it("limits how often new and changed data refreshes", async () => {
		const every = (refreshSeconds: number, source = json()) => ({
			name: "A",
			source,
			refreshSeconds,
		});
		const message = "more often than every 60 seconds";
		await expect(limited.datasets.create(org, every(30))).rejects.toThrow(
			message,
		);
		const id = await limited.datasets.create(org, every(60));
		await expect(limited.datasets.update(org, id, every(30))).rejects.toThrow(
			message,
		);
		// Typed data isn't refreshed, so there it means nothing until it changes.
		await limited.datasets.update(org, id, every(30, fixed(1)));
		await expect(limited.datasets.update(org, id, every(30))).rejects.toThrow(
			message,
		);
	});

	it("keeps refreshing data as often as it already did", async () => {
		const input = { name: "A", source: json(), refreshSeconds: 30 };
		const id = await core.datasets.create(org, input);
		await limited.datasets.update(org, id, { ...input, name: "B" });
		expect(await limited.datasets.get(org, id)).toMatchObject({
			name: "B",
			refreshSeconds: 30,
		});
	});

	async function pushable(team: string) {
		const id = await limited.datasets.create(team, {
			name: "A",
			source: { type: "push", kind: "number" },
		});
		return { id, token: await limited.datasets.createPushToken(team, id) };
	}

	it("limits pushes per team, also when they arrive at different servers at once", async () => {
		const [one, two] = [await pushable(org), await pushable(org)];
		const { worked, errors } = await settle(
			Array.from({ length: 12 }, (_, i) =>
				(servers[i % 2] as Core).datasets.push((i % 3 ? one : two).token, {
					value: i,
				}),
			),
		);
		expect(worked).toBe(3);
		for (const error of errors) {
			expect(isTooMany(error) && error.retryAfter).toBeGreaterThan(15);
			expect(isTooMany(error) && error.retryAfter).toBeLessThanOrEqual(20);
		}
		const other = await pushable(randomUUID());
		expect(await limited.datasets.push(other.token, { value: 1 })).toBe(true);
	});

	it("takes pushes again after the time it said, and keeps the last value until then", async () => {
		const { id, token } = await pushable(org);
		const push = (value: number) => limited.datasets.push(token, { value });
		for (const value of [1, 2, 3]) await push(value);
		await expect(push(4)).rejects.toThrow("3 times a minute");
		expect((await limited.datasets.get(org, id))?.value).toMatchObject({
			value: 3,
		});
		await core.pool.query(
			`UPDATE "PushLimit" SET "usedUntil" = "usedUntil" - interval '20 seconds' WHERE "orgId" = $1`,
			[org],
		);
		expect(await push(5)).toBe(true);
		await expect(push(6)).rejects.toThrow("3 times a minute");
	});

	it("has none on a server of your own", async () => {
		for (const kind of KINDS) {
			for (let i = 0; i < 30; i++) await add[kind](core, org);
			expect(await core.limits.usage(org, kind)).toBeNull();
		}
		expect(core.limits.values).toBeNull();
		const id = await core.datasets.create(org, {
			name: "A",
			source: json(),
			refreshSeconds: 30,
		});
		await core.datasets.update(org, id, {
			name: "A",
			source: { type: "push", kind: "number" },
		});
		const token = await core.datasets.createPushToken(org, id);
		for (let value = 0; value < 100; value++) {
			expect(await core.datasets.push(token, { value })).toBe(true);
		}
	});
});

describe("vault", () => {
	it("only opens a secret for the dataset it belongs to, with the same key", () => {
		const vault = createVault(secret);
		const sealed = vault.seal({ a: "b" }, "one");
		expect(vault.open(sealed, "one")).toEqual({ a: "b" });
		expect(() => vault.open(sealed, "two")).toThrow();
		expect(() => createVault(`${secret}!`).open(sealed, "one")).toThrow();
		expect(() => vault.open(`${sealed.slice(0, -2)}xx`, "one")).toThrow();
		expect(() => createVault("short")).toThrow("32 characters");
	});
});
