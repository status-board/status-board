import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import {
	BETA_LIMITS,
	blankDashboard,
	type Core,
	createCore,
} from "@status-board/server";
import { databaseOf } from "./database";
import { logOf } from "./log";

let site: Server;
let core: Core;
let asked = 0;

test.beforeAll(async ({ baseURL }) => {
	site = createServer((_, response) => {
		asked++;
		response
			.setHeader("content-type", "application/json")
			.end(JSON.stringify({ open: 37 }));
	});
	await new Promise<void>((done) => site.listen(0, "127.0.0.1", done));
	core = createCore({
		databaseUrl: await databaseOf(baseURL),
		secret: "only-for-the-end-to-end-tests-0123456789",
	});
});

test.afterAll(async () => {
	await core.close();
	site.close();
});

test("a failure is written down once, without anything private", async ({
	request,
	baseURL,
}) => {
	const written = async () => {
		const text = await readFile(logOf(new URL(baseURL ?? "").port), "utf8");
		return text.split("\n").filter((line) => line.startsWith("{"));
	};
	const token = await core.screens.addLink("team", {
		name: "Lobby",
		dashboardId: await core.dashboards.create("team", blankDashboard("Lobby")),
	});
	const screen = (await core.screens.list("team")).find(
		({ name }) => name === "Lobby",
	);
	const ask = () =>
		request.get("/api/screen?key=hunter2", {
			headers: { authorization: `Bearer ${token}` },
		});

	await core.pool.query('ALTER TABLE "DashboardVersion" RENAME TO "Away"');
	expect((await ask()).status()).toBe(500);
	await core.pool.query('ALTER TABLE "Away" RENAME TO "DashboardVersion"');
	expect((await ask()).status()).toBe(200);

	const failures = async () =>
		(await written()).filter((line) => line.includes("error"));
	await expect.poll(failures).toHaveLength(1);
	const [line = ""] = await failures();
	expect(JSON.parse(line)).toMatchObject({
		event: "request_failed",
		method: "GET",
		route: "/api/screen",
		screen: screen?.id,
		release: "0123abc",
		error: { sqlState: "42P01" },
	});
	// The names of our own functions have to survive the build.
	expect(line).toContain("show (");
	const log = await readFile(logOf(new URL(baseURL ?? "").port), "utf8");
	expect(log).not.toMatch(new RegExp(`${token}|hunter2|Lobby`));
});

test("anyone can ask whether screens get their data, and learns no more", async ({
	request,
}) => {
	const response = await request.get("/api/health/data");
	expect(response.status()).toBe(200);
	expect(await response.json()).toEqual({ ok: true });
});

test("data is refreshed when a screen asks, and not by the server itself", async ({
	request,
}) => {
	const { port } = site.address() as AddressInfo;
	const org = "team";
	const datasetId = await core.datasets.create(org, {
		name: "Orders",
		source: {
			type: "json",
			url: `http://127.0.0.1:${port}/`,
			mapping: { kind: "number", value: "open" },
		},
	});
	const dashboardId = await core.dashboards.create(org, {
		...blankDashboard("Shop"),
		grid: { columns: 2, rows: 2 },
		widgets: [
			{
				id: "orders",
				type: "number",
				title: "Orders",
				datasetId,
				position: { x: 0, y: 0, w: 1, h: 1 },
			},
		],
	});
	await core.dashboards.publish(org, dashboardId, 1, "ada");
	const token = await core.screens.addLink(org, { name: "Wall", dashboardId });

	// Longer than a server with a worker of its own would wait.
	await new Promise((done) => setTimeout(done, 3000));
	expect(asked).toBe(0);

	const ask = async () => {
		const response = await request.get("/api/screen", {
			headers: { authorization: `Bearer ${token}` },
		});
		expect(response.status()).toBe(200);
		return response.json();
	};
	const first = await ask();
	expect(first.state).toBe("showing");
	expect(first.data).toEqual({});
	await expect
		.poll(async () => (await ask()).data[datasetId])
		.toMatchObject({ kind: "number", value: 37 });
	expect(asked).toBe(1);
});

test("a script that sends too much is told how long to wait", async ({
	request,
}) => {
	const id = await core.datasets.create("busy", {
		name: "Sent in",
		source: { type: "push", kind: "number" },
	});
	const token = await core.datasets.createPushToken("busy", id);
	const send = () =>
		request.post("/api/push", {
			headers: { authorization: `Bearer ${token}` },
			data: { value: 1 },
		});
	const first = await send();
	expect(first.status()).toBe(200);
	// A few more than fit, because some room comes back in the meantime.
	const rest = await Promise.all(
		Array.from({ length: BETA_LIMITS.pushesPerMinute * 2 }, send),
	);
	const refused = rest.filter((r) => r.status() === 429);
	expect(refused.length).toBeGreaterThan(0);
	expect(rest.filter((r) => r.status() === 200).length).toBeGreaterThan(0);
	for (const answer of refused) {
		expect(Number(answer.headers()["retry-after"])).toBeGreaterThan(0);
		expect((await answer.json()).message).toContain("times a minute");
	}
});
