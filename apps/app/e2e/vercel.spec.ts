import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { blankDashboard, type Core, createCore } from "@status-board/server";
import { databaseOf } from "./database";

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
