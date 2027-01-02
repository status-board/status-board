// Takes the pictures of the product on status-board.io, from the built app with
// made-up data: pnpm build && pnpm --filter @status-board/app pictures
import { type ChildProcess, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { chromium, type Locator, type Page } from "@playwright/test";
import {
	dashboard,
	PRESET_NAMES,
	type PresetName,
	type WidgetData,
} from "@status-board/schema";
import { createCore } from "@status-board/server";
import { Client } from "pg";

const path = (relative: string) =>
	fileURLToPath(new URL(relative, import.meta.url));
const picture = (name: string) => path(`../../web/pictures/${name}.png`);

const PORT = 3140;
const DATA_PORT = 3141;
// The browser finds this name on this computer, so that the pictures show the
// address of the hosted version.
const SITE = "http://app.status-board.io";
const SECRET = "only-for-the-pictures-0123456789abcdef";
const NOW = new Date("2027-01-12T10:24:00");
const TV = { width: 1920, height: 1080 };

const admin =
	process.env.TEST_DATABASE_URL ??
	"postgres://postgres:postgres@127.0.0.1:5432/postgres";
const database = `status_board_pictures_${process.pid}`;
const databaseUrl = new URL(admin);
databaseUrl.pathname = `/${database}`;

async function query(url: string, sql: string) {
	const client = new Client({ connectionString: url });
	await client.connect();
	const { rows } = await client.query(sql);
	await client.end();
	return rows;
}

const at = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const line = (name: string, labels: string[], values: number[]) => ({
	name,
	points: labels.map((x, i) => ({ x, y: values[i] ?? null })),
});
const hours = Array.from(
	{ length: 25 },
	(_, i) => `${String((10 + i) % 24).padStart(2, "0")}:00`,
);
const time = (day: number, clock: string) =>
	new Date(`2027-01-${day}T${clock}:00`).toISOString();

const DATA = {
	"Open pull requests": { kind: "number", value: 14, previous: 17 },
	"Response time": {
		kind: "series",
		series: [
			line(
				"Checkout",
				hours,
				[
					182, 176, 190, 204, 198, 187, 172, 168, 161, 150, 139, 128, 121, 118,
					116, 119, 117, 124, 138, 151, 170, 188, 242, 211, 186,
				],
			),
			line(
				"Search",
				hours,
				[
					96, 92, 98, 104, 107, 101, 95, 90, 88, 82, 77, 71, 68, 66, 64, 65, 67,
					70, 76, 84, 92, 98, 103, 99, 94,
				],
			),
		],
	},
	Sites: {
		kind: "status",
		items: [
			{ name: "Website", state: "ok", detail: "84 ms" },
			{ name: "API", state: "ok", detail: "41 ms" },
			{ name: "Search", state: "warning", detail: "Slow" },
			{ name: "Help center", state: "ok", detail: "120 ms" },
		],
	},
	Deploys: {
		kind: "series",
		series: [
			line("Production", ["Wed", "Thu", "Fri", "Mon", "Tue"], [6, 4, 2, 7, 3]),
			line("Staging", ["Wed", "Thu", "Fri", "Mon", "Tue"], [11, 9, 6, 12, 5]),
		],
	},
	"Open orders": { kind: "number", value: 37, previous: 29 },
	"Orders a day": {
		kind: "series",
		series: [
			line(
				"Orders",
				["Wed", "Thu", "Fri", "Sat", "Sun", "Mon", "Tue"],
				[184, 201, 263, 392, 341, 176, 118],
			),
		],
	},
	"Best sellers": {
		kind: "table",
		columns: ["Product", "Sold", "Left"],
		rows: [
			["Filter coffee, 1 kg", 84, 120],
			["Espresso, 250 g", 61, 18],
			["Paper filters", 47, 230],
			["Travel mug", 22, 9],
		],
	},
	Meetings: {
		kind: "events",
		events: [
			["Fire alarm test", 12, "11:00", "11:15"],
			["Supplier visit, room 2", 12, "13:30", "14:30"],
			["Team lunch", 12, "15:00", "16:00"],
			["New starters arrive", 13, "09:00", "09:30"],
			["Building tour", 13, "10:00", "11:00"],
			["Interview, room 1", 13, "14:00", "15:00"],
			["Window cleaning", 14, "08:00", "12:00"],
			["Board meeting, room 2", 14, "13:00", "15:00"],
			["Evening class", 14, "18:00", "20:00"],
		].map(([title, day, start, end]) => ({
			title: String(title),
			start: time(Number(day), String(start)),
			end: time(Number(day), String(end)),
			allDay: false,
		})),
	},
} satisfies Record<string, WidgetData>;

type Name = keyof typeof DATA;

/** The dashboards, given the id of each dataset. */
const boards = (id: (name: Name) => string) => ({
	engineering: {
		name: "Engineering (sample data)",
		grid: { columns: 6, rows: 4 },
		widgets: [
			{
				id: "prs",
				type: "number",
				title: "Open pull requests",
				datasetId: id("Open pull requests"),
				position: at(0, 0, 2, 2),
			},
			{
				id: "latency",
				type: "chart",
				title: "Response time (ms)",
				datasetId: id("Response time"),
				position: at(2, 0, 4, 2),
			},
			{
				id: "sites",
				type: "status",
				title: "Sites",
				datasetId: id("Sites"),
				position: at(0, 2, 2, 2),
			},
			{
				id: "deploys",
				type: "chart",
				style: "bar",
				title: "Deploys",
				datasetId: id("Deploys"),
				position: at(2, 2, 2, 2),
			},
			{ id: "clock", type: "clock", position: at(4, 2, 2, 1) },
			{
				id: "note",
				type: "text",
				text: "Release on Thursday. Merge by Wednesday noon.",
				position: at(4, 3, 2, 1),
			},
		],
	},
	shop: {
		name: "Shop (sample data)",
		theme: { preset: "day" },
		grid: { columns: 6, rows: 4 },
		widgets: [
			{
				id: "orders-a-day",
				type: "chart",
				style: "bar",
				title: "Orders a day",
				datasetId: id("Orders a day"),
				position: at(0, 0, 4, 2),
			},
			{
				id: "orders",
				type: "number",
				title: "Open orders",
				datasetId: id("Open orders"),
				position: at(4, 0, 2, 2),
			},
			{
				id: "best",
				type: "table",
				title: "Best sellers this week",
				datasetId: id("Best sellers"),
				position: at(0, 2, 6, 2),
			},
		],
	},
	lobby: {
		name: "Front desk (sample data)",
		showName: false,
		theme: { preset: "paper" },
		grid: { columns: 6, rows: 4 },
		widgets: [
			{
				id: "logo",
				type: "image",
				url: `http://127.0.0.1:${DATA_PORT}/logo.svg`,
				position: at(0, 0, 3, 1),
			},
			{
				id: "clock",
				type: "clock",
				hours: "12",
				position: at(0, 1, 3, 2),
			},
			{
				id: "meetings",
				type: "calendar",
				title: "Meetings (sample data)",
				datasetId: id("Meetings"),
				position: at(3, 0, 3, 4),
			},
			{
				id: "note",
				type: "text",
				text: "Visitors, please sign in at the desk.",
				position: at(0, 3, 3, 1),
			},
		],
	},
});

const logo = readFileSync(
	path("../../../packages/brand/status-board-logo.svg"),
	"utf8",
);

/** The logo on the front desk, and a shop's reply to point at. */
const files = createServer((request, response) => {
	if (request.url === "/logo.svg") {
		response.setHeader("content-type", "image/svg+xml");
		// An image widget without a title has no margin of its own.
		response.end(
			logo.replace(/viewBox="[^"]*"/, 'viewBox="-190 -140 1903 600"'),
		);
		return;
	}
	response.setHeader("content-type", "application/json");
	response.end(
		JSON.stringify({
			shop: "Sample shop",
			orders: { open: 37, packed: 12, sent: 418 },
			yesterday: { open: 29, packed: 15 },
		}),
	);
});

async function ready() {
	for (let tries = 0; tries < 100; tries++) {
		const response = await fetch(`http://127.0.0.1:${PORT}/api/health`).catch(
			() => null,
		);
		if (response?.ok) return;
		await new Promise((done) => setTimeout(done, 200));
	}
	throw new Error("The app didn't start.");
}

/** Waits for fonts, data and pictures, then takes the picture. */
async function shoot(page: Page, name: string, parts?: Locator[], space = 28) {
	// Screens keep asking the server, so this can't wait for silence.
	await page.evaluate(() => document.fonts.ready);
	await page.waitForTimeout(1200);
	await page.screenshot({
		path: picture(name),
		animations: "disabled",
		...(parts && { clip: await around(parts, space) }),
	});
}

/** The smallest box with all of these in it, and some space around it. */
async function around(parts: Locator[], space: number) {
	const boxes = [];
	for (const part of parts) {
		const box = await part.boundingBox();
		if (!box) throw new Error("Something to take a picture of is missing.");
		boxes.push(box);
	}
	const x = Math.min(...boxes.map((b) => b.x)) - space;
	const y = Math.min(...boxes.map((b) => b.y)) - space;
	return {
		x,
		y,
		width: Math.max(...boxes.map((b) => b.x + b.width)) + space - x,
		height: Math.max(...boxes.map((b) => b.y + b.height)) + space - y,
	};
}

await query(admin, `CREATE DATABASE ${database}`);
files.listen(DATA_PORT, "127.0.0.1");
let server: ChildProcess | undefined;
const core = createCore({ databaseUrl: databaseUrl.href, secret: SECRET });
const browser = await chromium.launch({
	args: [`--host-resolver-rules=MAP app.status-board.io:80 127.0.0.1:${PORT}`],
});

try {
	server = spawn(
		process.execPath,
		[path("../.next/standalone/apps/app/server.js")],
		{
			stdio: "inherit",
			env: {
				...process.env,
				PORT: String(PORT),
				HOSTNAME: "127.0.0.1",
				DATABASE_URL: databaseUrl.href,
				DATABASE_URL_UNPOOLED: databaseUrl.href,
				STATUS_BOARD_SECRET: SECRET,
				STATUS_BOARD_URL: SITE,
				STATUS_BOARD_ALLOW_PRIVATE_NETWORK: "true",
				CLERK_SECRET_KEY: "",
				NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "",
			},
		},
	);
	await ready();

	const open = async (viewport: { width: number; height: number }) => {
		const made = await browser.newContext({
			viewport,
			deviceScaleFactor: viewport.width === TV.width ? 1.5 : 2,
			locale: "en-US",
		});
		await made.clock.setFixedTime(NOW);
		return made;
	};

	/** What a link to the site looks like in a chat. */
	async function shareImage() {
		const inline = (type: string, file: string) =>
			`data:${type};base64,${readFileSync(file, "base64")}`;
		const font = path(
			"../node_modules/@expo-google-fonts/exo/600SemiBold/Exo_600SemiBold.ttf",
		);
		const share = await browser.newPage({
			viewport: { width: 1200, height: 630 },
		});
		await share.setContent(`<style>
			@font-face { font-family: Exo; src: url(${inline("font/ttf", font)}) }
			body { margin: 0; height: 630px; overflow: hidden; background: #dfe5ea;
				color: #17202a; font: 56px/1.1 Exo; padding: 52px 64px; box-sizing: border-box }
			p { margin: 30px 0 38px; letter-spacing: -0.01em }
			.logo { display: block; height: 52px }
			.tv { display: block; box-sizing: border-box; width: 1072px; background: #07090b;
				padding: 8px; border-radius: 8px; box-shadow: 0 10px 28px rgb(0 0 0 / 0.28) }
		</style>
		<img class="logo" src="${inline("image/svg+xml", path("../../../packages/brand/status-board-logo.svg"))}">
		<p>Dashboards for the screens on your wall</p>
		<img class="tv" src="${inline("image/png", picture("engineering-night"))}">`);
		await share.evaluate(() => document.fonts.ready);
		await share.screenshot({ path: path("../../web/app/opengraph-image.png") });
		await share.close();
	}

	const context = await open({ width: 1440, height: 900 });
	const page = await context.newPage();
	await page.goto(`${SITE}/sign-in`);
	await page.getByLabel("Your name").fill("Ada");
	await page.getByLabel("Email").fill("ada@example.com");
	await page.getByLabel("Password").fill("a long password");
	await page.getByRole("button", { name: "Create account" }).click();
	await page.getByRole("heading", { name: "Make your first" }).waitFor();

	const [team] = await query(
		databaseUrl.href,
		`SELECT "organizationId" AS org, "userId" AS person FROM auth.member`,
	);
	const ids = new Map<string, string>();
	for (const [name, data] of Object.entries(DATA)) {
		ids.set(
			name,
			await core.datasets.create(team.org, {
				name,
				source: { type: "fixed", data },
			}),
		);
	}
	const made = boards((name) => ids.get(name) ?? "");

	/** Publishes a dashboard and opens it as a screen would. */
	async function onScreen(
		board: (typeof made)[keyof typeof made],
		name: string,
		preset?: PresetName,
	) {
		const draft = dashboard.parse({
			formatVersion: 1,
			...board,
			...(preset && { theme: { preset } }),
		});
		const id = await core.dashboards.create(team.org, draft);
		await core.dashboards.publish(team.org, id, 1, team.person);
		const token = await core.screens.addLink(team.org, {
			name,
			dashboardId: id,
		});
		const tv = await open(TV);
		const screen = await tv.newPage();
		await screen.goto(`${SITE}/screen#${token}`);
		await shoot(screen, name);
		await tv.close();
		return id;
	}

	const [shop] = await Promise.all([
		onScreen(made.shop, "shop"),
		onScreen(made.lobby, "front-desk"),
		...PRESET_NAMES.map((preset) =>
			onScreen(made.engineering, `engineering-${preset}`, preset),
		),
	]);
	await shareImage();

	const tv = await open(TV);
	const screen = await tv.newPage();
	await screen.goto(`${SITE}/screen`);
	const code = await screen
		.getByText(/^[A-Z0-9]{3} [A-Z0-9]{3}$/)
		.textContent();
	await shoot(screen, "code");
	await tv.close();

	for (const colorScheme of ["light", "dark"] as const) {
		await page.emulateMedia({ colorScheme });
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto(`${SITE}/dashboards/${shop}`);
		await page.getByRole("button", { name: /^Orders a day, / }).click();
		// A change that isn't published yet.
		await page.getByText("Lines", { exact: true }).click();
		await page.getByText("Bars", { exact: true }).click();
		await page.getByText("Saved", { exact: true }).waitFor();
		await shoot(page, `editor-${colorScheme}`);

		await page.goto(`${SITE}/screens`);
		await page.getByRole("textbox", { name: "Code" }).fill(code ?? "");
		await page.getByRole("textbox", { name: "Name" }).fill("Shop floor");
		await page
			.getByRole("combobox", { name: "Dashboard", exact: true })
			.selectOption(shop);
		await page.getByRole("heading", { name: "Add a screen" }).click();
		await shoot(page, `add-screen-${colorScheme}`, [
			page.getByRole("heading", { name: "Add a screen" }),
			page.getByRole("textbox", { name: "Name" }),
			page.getByRole("button", { name: "Add screen" }),
		]);

		await page.goto(`${SITE}/data/new?kind=number`);
		await page.getByLabel("Name", { exact: true }).fill("Open orders");
		await page.getByRole("radio", { name: /^JSON address/ }).check();
		await page
			.getByRole("textbox", { name: "Address" })
			.fill(`http://127.0.0.1:${DATA_PORT}/orders.json`);
		await page.getByRole("button", { name: "Load the reply" }).click();
		await page.getByRole("button", { name: "open: 37" }).click();
		await page.getByRole("button", { name: "Try it" }).click();
		await page.getByText("37", { exact: true }).last().waitFor();
		// Only the reply and the number: the address is on this computer.
		// A short window leaves room to scroll the reply to the top.
		await page.setViewportSize({ width: 1440, height: 560 });
		const reply = page.locator("form .overflow-auto");
		await reply.evaluate((e) =>
			window.scrollBy(0, e.getBoundingClientRect().top - 32),
		);
		await shoot(
			page,
			`data-${colorScheme}`,
			[
				reply,
				page.getByText("Click the value in the reply"),
				page.locator("form > div").last().locator("> div").first(),
				page.getByRole("button", { name: "Try it" }),
			],
			16,
		);
	}
} finally {
	await browser.close();
	await core.close();
	files.close();
	server?.kill();
	await query(admin, `DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
}
