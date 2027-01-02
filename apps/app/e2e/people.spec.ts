import { type BrowserContext, expect, type Page, test } from "@playwright/test";

const ACCOUNT = {
	name: "Ada",
	email: "ada@example.com",
	password: "a long password",
};

let context: BrowserContext;
let page: Page;

// Each test carries on where the one before it stopped.
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
	context = await browser.newContext();
	page = await context.newPage();
	await page.goto("/");
	await page.getByLabel("Your name").fill(ACCOUNT.name);
	await page.getByLabel("Email").fill(ACCOUNT.email);
	await page.getByLabel("Password").fill(ACCOUNT.password);
	await page.getByRole("button", { name: "Create account" }).click();
	await page.getByRole("button", { name: "Start with the example" }).click();
	await expect(page).toHaveURL(/\/dashboards\//);
});

test.afterAll(() => context.close());

test("an invited person joins the team, but can't invite others", async ({
	browser,
	request,
}) => {
	await page.goto("/people");
	await page.getByLabel("Their email").fill(ACCOUNT.email);
	await page.getByRole("button", { name: "Make link" }).click();
	await expect(page.getByText("already has an account here")).toBeVisible();

	await page.getByLabel("Their email").fill("Bob@example.com");
	const asked = page.waitForRequest((r) => "next-action" in r.headers());
	await page.getByRole("button", { name: "Make link" }).click();
	const inviteRequest = await asked;
	const link = page.getByRole("status").getByText(/\/join\//);
	const address = (await link.textContent()) ?? "";

	// Neither the address nor the link is enough without the other.
	let visitor = 0;
	const join = (email: string, invitation?: string) =>
		request.post("/api/auth/sign-up/email", {
			headers: {
				// One address can only try a few times in a row.
				"x-forwarded-for": `203.0.113.${++visitor}`,
				...(invitation && { "x-invitation": invitation }),
			},
			data: { name: "Eve", email, password: "another long password" },
		});
	expect((await join("bob@example.com")).status()).toBe(403);
	const invitation = address.split("/").at(-1) ?? "";
	expect((await join("eve@example.com", invitation)).status()).toBe(403);

	const bobs = await browser.newContext();
	const bob = await bobs.newPage();
	bob.on("pageerror", (error) => {
		throw error;
	});
	await bob.goto(address);
	await expect(
		bob.getByRole("heading", { name: "Join Ada's boards" }),
	).toBeVisible();
	await expect(bob.getByLabel("Email")).toHaveValue("bob@example.com");
	await bob.getByLabel("Your name").fill("Bob");
	await bob.getByLabel("Password").fill("another long password");
	await bob.getByRole("button", { name: "Create account" }).click();
	await expect(bob.getByRole("link", { name: "Example" })).toBeVisible();

	// The link is used up.
	const stranger = await browser.newContext();
	const strange = await stranger.newPage();
	await strange.goto(address);
	await expect(strange.getByText("doesn't work any more")).toBeVisible();
	await stranger.close();

	await bob.goto("/people");
	await expect(bob.getByText("ada@example.com")).toBeVisible();
	await expect(bob.getByRole("button", { name: "Make link" })).toBeHidden();
	await expect(bob.getByRole("button", { name: /^Remove/ })).toBeHidden();
	// The same request that Ada's form sent, now from Bob.
	const { "next-action": action = "", "content-type": type = "" } =
		inviteRequest.headers();
	const refused = await bob.request.post("/people", {
		headers: {
			"next-action": action,
			"content-type": type,
			origin: new URL(page.url()).origin,
		},
		data: inviteRequest.postData() ?? "",
	});
	expect(await refused.text()).toContain("not allowed to invite");
	expect(
		(
			await bob.request.post("/api/auth/organization/invite-member", {
				data: {},
			})
		).status(),
	).toBe(404);

	// A removed person is out at once, even with a session that hasn't ended.
	await page.reload();
	page.once("dialog", (d) => d.accept());
	await page.getByRole("button", { name: "Remove Bob" }).click();
	await expect(page.getByText("bob@example.com")).toBeHidden();
	await bob.goto("/");
	await expect(bob).toHaveURL(/sign-in/);
	const again = await request.post("/api/auth/sign-in/email", {
		data: { email: "bob@example.com", password: "another long password" },
	});
	expect(again.status()).toBe(401);
	expect((await join("bob@example.com", invitation)).status()).toBe(403);
	await bobs.close();
});

test("a cancelled invitation stops working", async ({ browser }) => {
	await page.goto("/people");
	await page.getByLabel("Their email").fill("dan@example.com");
	await page.getByRole("button", { name: "Make link" }).click();
	const address = await page
		.getByRole("status")
		.getByText(/\/join\//)
		.textContent();
	await page
		.getByRole("button", { name: "Cancel the invitation for dan@example.com" })
		.click();
	await expect(
		page.getByRole("button", { name: /^Cancel the invitation/ }),
	).toBeHidden();
	const other = await browser.newContext();
	const dan = await other.newPage();
	await dan.goto(address ?? "");
	await expect(dan.getByText("doesn't work any more")).toBeVisible();
	await other.close();
});
