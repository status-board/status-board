import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";

const ACCOUNT = {
	name: "Ada",
	email: "ada@example.com",
	password: "a long password",
};

const EXAMPLE_TEXT = "Click a widget to change it.";

/** Something on the web with data in it. */
const REPLY = {
	shop: {
		orders: { open: 37 },
		days: [
			{ day: "Mon", sold: 5 },
			{ day: "Tue", sold: 9 },
		],
	},
};

let site: Server;
let siteUrl: string;
let context: BrowserContext;
let page: Page;
const pageErrors: string[] = [];

const watch = (p: Page) => {
	p.on("pageerror", (e) => pageErrors.push(e.message));
	p.on("console", (m) => {
		if (m.type() === "error") pageErrors.push(m.text());
	});
};

const saved = () =>
	expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

async function publish() {
	await page.getByRole("button", { name: "Publish" }).click();
	await expect(page.getByText("Published. Screens change")).toBeVisible();
}

// Each test carries on where the one before it stopped.
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
	site = createServer((_, response) =>
		response
			.setHeader("content-type", "application/json")
			.end(JSON.stringify(REPLY)),
	);
	await new Promise<void>((done) => site.listen(0, "127.0.0.1", done));
	siteUrl = `http://127.0.0.1:${(site.address() as AddressInfo).port}/shop.json`;
	context = await browser.newContext();
	page = await context.newPage();
	watch(page);
});

test.afterAll(async () => {
	await context.close();
	site.close();
});

test.afterEach(() => {
	expect(pageErrors.splice(0)).toEqual([]);
});

test("the first visitor sets up the server", async ({ request }) => {
	await page.goto("/");
	await expect(
		page.getByRole("heading", { name: "Set up Status Board" }),
	).toBeVisible();
	await page.getByLabel("Your name").fill(ACCOUNT.name);
	await page.getByLabel("Email").fill(ACCOUNT.email);
	await page.getByLabel("Password").fill(ACCOUNT.password);
	await page.getByRole("button", { name: "Create account" }).click();
	await expect(
		page.getByRole("heading", { name: "Make your first dashboard" }),
	).toBeVisible();

	// Nobody else can make an account after that.
	const second = await request.post("/api/auth/sign-up/email", {
		data: { ...ACCOUNT, email: "eve@example.com" },
	});
	expect(second.status()).toBe(403);
});

test("widgets move, resize and undo", async () => {
	await page.getByRole("button", { name: "Start with the example" }).click();
	const orders = page.getByRole("button", { name: /^Open orders, / });
	const clock = page.getByRole("button", { name: /^Clock, / });
	await expect(orders).toHaveAccessibleName(
		"Open orders, column 1, row 1, 2 by 2",
	);

	// Dropped on the clock, which makes way for it.
	const from = await orders.boundingBox();
	const to = await clock.boundingBox();
	if (!from || !to) throw new Error("The widgets aren't drawn.");
	await page.mouse.move(from.x + 20, from.y + 20);
	await page.mouse.down();
	await page.mouse.move(to.x + 20, to.y + 20, { steps: 8 });
	await page.mouse.up();
	await expect(orders).toHaveAccessibleName(
		"Open orders, column 4, row 3, 2 by 2",
	);
	await expect(clock).toHaveAccessibleName("Clock, column 1, row 2, 2 by 1");

	await page.getByRole("button", { name: "Undo" }).click();
	await expect(orders).toHaveAccessibleName(
		"Open orders, column 1, row 1, 2 by 2",
	);
	await expect(clock).toHaveAccessibleName("Clock, column 4, row 3, 3 by 1");

	const handle = await page.getByTestId("resize").boundingBox();
	if (!handle) throw new Error("There is no handle.");
	await page.mouse.move(handle.x + 10, handle.y + 10);
	await page.mouse.down();
	await page.mouse.move(handle.x - from.width / 2, handle.y + 10, { steps: 8 });
	await page.mouse.up();
	await expect(orders).toHaveAccessibleName(
		"Open orders, column 1, row 1, 1 by 2",
	);

	// The same with the keyboard.
	await orders.focus();
	await page.keyboard.press("Shift+ArrowRight");
	await expect(orders).toHaveAccessibleName(
		"Open orders, column 1, row 1, 2 by 2",
	);

	await saved();
	await page.reload();
	await expect(orders).toHaveAccessibleName(
		"Open orders, column 1, row 1, 2 by 2",
	);
});

test("a second window can't overwrite newer changes", async () => {
	const other = await context.newPage();
	watch(other);
	await other.goto(page.url());
	await page.getByRole("button", { name: /^Clock, / }).click();
	await page.getByLabel("Show the date").uncheck();
	await saved();
	await other.getByRole("button", { name: /^Clock, / }).click();
	await other.getByRole("radio", { name: "12-hour" }).check();
	await expect(other.getByRole("button", { name: "Reload" })).toBeVisible();
	await expect(other.getByRole("button", { name: "Publish" })).toBeDisabled();
	other.once("dialog", (d) => d.accept());
	await other.getByRole("button", { name: "Reload" }).click();
	await other.getByRole("button", { name: /^Clock, / }).click();
	await expect(other.getByLabel("Show the date")).not.toBeChecked();
	await other.close();
});

test("a widget shows data from an address", async () => {
	await page.getByRole("button", { name: /^Open orders, / }).click();
	await page.getByRole("link", { name: "Connect new data" }).click();
	await page.getByLabel("Name", { exact: true }).fill("Shop orders");
	await page.getByRole("radio", { name: /^JSON address/ }).check();
	await page.getByRole("textbox", { name: "Address" }).fill(siteUrl);
	await page.getByRole("button", { name: "Load the reply" }).click();
	await page.getByRole("button", { name: "open: 37" }).click();
	await expect(page.getByLabel("The number")).toHaveValue("shop.orders.open");
	await page.getByRole("button", { name: "Try it" }).click();
	await expect(page.getByText("37", { exact: true })).toBeVisible();
	await page.getByRole("button", { name: "Save" }).click();

	await expect(page).toHaveURL(/\/dashboards\//);
	await expect(
		page
			.getByRole("combobox", { name: "Data" })
			.getByRole("option", { selected: true }),
	).toHaveText("Shop orders");
	await expect(page.getByText("37", { exact: true })).toBeVisible();
	await saved();
});

test("a screen is added with its code and follows changes", async ({
	browser,
}) => {
	const editor = page.url();
	await page.getByRole("button", { name: "Dashboard settings" }).click({
		position: { x: 5, y: 5 },
	});
	await page.getByText("Day", { exact: true }).click();
	await publish();

	const tv = await browser.newContext({
		viewport: { width: 1920, height: 1080 },
	});
	const screen = await tv.newPage();
	watch(screen);
	await screen.goto("/screen");
	const shown = screen.getByText(/^[A-Z0-9]{3} [A-Z0-9]{3}$/);
	const code = await shown.textContent();

	await page.goto("/screens");
	await page.getByRole("textbox", { name: "Code" }).fill(code ?? "");
	await page.getByRole("textbox", { name: "Name" }).fill("Lobby");
	await page
		.getByRole("combobox", { name: "Dashboard", exact: true })
		.selectOption("Example");
	await page.getByRole("button", { name: "Add screen" }).click();
	await expect(page.getByText("Lobby is added.")).toBeVisible();

	await expect(screen.getByText("37", { exact: true })).toBeVisible({
		timeout: 12_000,
	});
	// The color of the chosen theme.
	const background = await screen.evaluate(() => {
		let element = document.elementFromPoint(5, 5);
		while (element) {
			const color = getComputedStyle(element).backgroundColor;
			if (color !== "rgba(0, 0, 0, 0)") return color;
			element = element.parentElement;
		}
		return "";
	});
	expect(background).toBe("rgb(227, 232, 237)");

	// A change stays off the wall until it is published.
	await page.goto(editor);
	await page.getByRole("button", { name: /^Text, / }).click();
	await page
		.getByRole("textbox", { name: "Text", exact: true })
		.fill("Back at two");
	await saved();
	await screen.waitForTimeout(6000);
	await expect(screen.getByText("Back at two")).toBeHidden();
	await publish();
	await expect(screen.getByText("Back at two")).toBeVisible({
		timeout: 12_000,
	});

	// Removing it takes the dashboard off the screen.
	await page.goto("/screens");
	page.once("dialog", (d) => d.accept());
	await page.getByRole("button", { name: "Remove Lobby" }).click();
	await expect(shown).toBeVisible({ timeout: 12_000 });
	await tv.close();
});

test("a script sends data to a screen opened with a link", async ({
	browser,
	request,
}) => {
	await page.goto("/data/new?kind=number");
	await page.getByLabel("Name", { exact: true }).fill("Sent in");
	await page.getByRole("radio", { name: /^Sent to us/ }).check();
	await page.getByRole("button", { name: "Save" }).click();
	await page.getByRole("button", { name: /token/i }).click();
	const token = (
		await page
			.getByText(/sb_push_[\w-]+/)
			.first()
			.textContent()
	)?.match(/sb_push_[\w-]+/)?.[0];

	const push = (value: unknown, bearer = token) =>
		request.post("/api/push", {
			headers: { authorization: `Bearer ${bearer}` },
			data: value as object,
		});
	expect((await push({ value: 501 })).status()).toBe(200);
	expect((await push({ value: "many" })).status()).toBe(422);
	expect((await push({ value: 1 }, `${token}x`)).status()).toBe(401);

	await page.goto("/");
	await page.getByRole("link", { name: "Example" }).first().click();
	await page.getByRole("button", { name: /^Open orders, / }).click();
	await page.getByRole("combobox", { name: "Data" }).selectOption("Sent in");
	await publish();

	await page.goto("/screens");
	await page.getByRole("radio", { name: "Make a link to open on it" }).check();
	await page.getByRole("textbox", { name: "Name" }).fill("Kitchen");
	await page.getByRole("button", { name: "Make link" }).click();
	const link = await page
		.getByRole("link", { name: /\/screen#/ })
		.getAttribute("href");

	const tv = await browser.newContext();
	const screen = await tv.newPage();
	watch(screen);
	await screen.goto(link ?? "");
	await expect(screen.getByText("501", { exact: true })).toBeVisible();
	expect(screen.url()).not.toContain("#");

	expect((await push({ value: 502 })).status()).toBe(200);
	await expect(screen.getByText("502", { exact: true })).toBeVisible({
		timeout: 12_000,
	});
	await tv.close();
});

test("a screen moves its picture a little, unless it is held still", async ({
	browser,
}) => {
	const tv = await browser.newContext({
		viewport: { width: 1920, height: 1080 },
	});
	const screen = await tv.newPage();
	watch(screen);
	await screen.clock.install();
	const place = (text: string | RegExp) =>
		screen.getByText(text).first().boundingBox();
	const minutes = (count: number) => screen.clock.runFor(count * 60_000);

	await screen.goto("/screen");
	const words = /^To add this screen/;
	await expect(screen.getByText(words)).toBeVisible();
	const before = await place(words);
	await minutes(1);
	const after = await place(words);
	if (!before || !after) throw new Error("There is no code.");
	// One pixel, to the side or down.
	expect(
		Math.abs(after.x - before.x) + Math.abs(after.y - before.y),
	).toBeCloseTo(1);

	await screen.goto("/screen?step=20");
	await expect(screen.getByText("Open pull requests")).toBeVisible();
	const still = await screen.screenshot();
	await minutes(45);
	expect(await screen.screenshot()).toEqual(still);
	await tv.close();
});

test("an earlier version goes back on the screens", async ({ browser }) => {
	await page.goto("/screens");
	await page.getByRole("radio", { name: "Make a link to open on it" }).check();
	await page.getByRole("textbox", { name: "Name" }).fill("Hall");
	await page.getByRole("button", { name: "Make link" }).click();
	const link = await page
		.getByRole("link", { name: /\/screen#/ })
		.getAttribute("href");
	const tv = await browser.newContext();
	const screen = await tv.newPage();
	watch(screen);
	await screen.goto(link ?? "");
	await expect(screen.getByText("Back at two")).toBeVisible();

	await page.goto("/");
	await page.getByRole("link", { name: "Example" }).first().click();
	await page.getByRole("button", { name: /^Text, / }).click();
	const text = page.getByRole("textbox", { name: "Text", exact: true });

	// An earlier version comes back without losing what isn't published.
	await text.fill("Not ready");
	await saved();
	await page.getByRole("button", { name: "Versions" }).click();
	await expect(
		page.getByRole("button", { name: /^Version 3 ?On screens.* by Ada$/ }),
	).toBeVisible();
	await page.getByRole("button", { name: /^Version 1/ }).click();
	await expect(page.getByRole("heading", { name: "Version 1" })).toBeVisible();
	await expect(page.getByText(EXAMPLE_TEXT)).toBeVisible();
	await page.getByRole("button", { name: "Put on screens" }).click();
	await expect(page.getByText("Version 1 is back.")).toBeVisible();
	await expect(text).toHaveValue("Not ready");
	await expect(screen.getByText(EXAMPLE_TEXT)).toBeVisible({
		timeout: 12_000,
	});
	await expect(screen.getByText("Back at two")).toBeHidden();

	// Without such changes, the editor goes back too.
	await publish();
	await page.getByRole("button", { name: "Versions" }).click();
	await page.getByRole("button", { name: /^Version 2/ }).click();
	await expect(page.getByRole("heading", { name: "Version 2" })).toBeVisible();
	await page.getByRole("button", { name: "Put on screens" }).click();
	await expect(page.getByRole("button", { name: "Published" })).toBeDisabled();
	await expect(text).toHaveValue("Back at two");

	// What is on the screens can replace changes, and is published already.
	await text.fill("Never mind");
	await saved();
	await page.getByRole("button", { name: "Versions" }).click();
	page.once("dialog", (d) => d.accept());
	await page.getByRole("button", { name: "Open in the editor" }).click();
	await expect(text).toHaveValue("Back at two");
	await expect(page.getByRole("button", { name: "Published" })).toBeDisabled();
	await saved();
	await page.reload();
	await expect(page.getByRole("button", { name: "Published" })).toBeDisabled();
	await expect(screen.getByText("Back at two")).toBeVisible({
		timeout: 12_000,
	});
	await tv.close();
});

test("pages are closed after signing out", async ({ request }) => {
	await page.goto("/");
	await page.getByRole("button", { name: "Sign out" }).click();
	await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
	await page.goto("/data");
	await expect(page).toHaveURL(/sign-in/);
	expect((await request.get("/api/values?ids=x")).status()).toBe(401);
});
