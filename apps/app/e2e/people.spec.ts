import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { Client } from "pg";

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

/** Runs the command that an owner uses on the server. */
async function resetOnServer(baseURL: string, email: string) {
	const url = new URL(
		process.env.TEST_DATABASE_URL ??
			"postgres://postgres:postgres@127.0.0.1:5432/postgres",
	);
	const client = new Client({ connectionString: url.href });
	await client.connect();
	const { rows } = await client.query(
		"SELECT datname FROM pg_database WHERE datname LIKE $1 ORDER BY oid DESC",
		[`status_board_e2e_${new URL(baseURL).port}_%`],
	);
	await client.end();
	url.pathname = `/${rows[0].datname}`;
	return execFileSync(
		process.execPath,
		[
			fileURLToPath(
				new URL(
					"../.next/standalone/apps/app/reset-password.ts",
					import.meta.url,
				),
			),
			email,
		],
		{
			env: { DATABASE_URL: url.href, STATUS_BOARD_URL: baseURL },
			encoding: "utf8",
			stdio: "pipe",
		},
	);
}

test("forgotten passwords are replaced with a link", async ({
	browser,
	request,
	baseURL,
}) => {
	if (!baseURL) throw new Error("Set baseURL in playwright.config.ts.");
	let visitor = 0;
	const post = (path: string, data: object) =>
		request.post(`/api/auth/${path}`, {
			headers: {
				origin: baseURL,
				"x-forwarded-for": `198.51.100.${++visitor}`,
			},
			data,
		});
	const signIn = async (email: string, password: string) =>
		(await post("sign-in/email", { email, password })).status();

	// Cy may invite people, but doesn't run the server.
	await page.goto("/people");
	await page.getByLabel("Their email").fill("cy@example.com");
	await page.getByLabel("Can also invite").check();
	await page.getByRole("button", { name: "Make link" }).click();
	const invitation = (
		await page
			.getByRole("status")
			.getByText(/\/join\//)
			.textContent()
	)
		?.split("/")
		.at(-1);
	const first = "the first password";
	const cys = await browser.newContext({ baseURL });
	const joined = await cys.request.post("/api/auth/sign-up/email", {
		headers: { "x-invitation": invitation ?? "" },
		data: { name: "Cy", email: "cy@example.com", password: first },
	});
	expect(joined.status()).toBe(200);

	await page.reload();
	const resetCy = page.getByRole("button", {
		name: "Reset the password of Cy",
	});
	const link = page.getByRole("status").getByText(/\/reset\//);
	await resetCy.click();
	const old = (await link.textContent()) ?? "";
	const asked = page.waitForRequest((r) => "next-action" in r.headers());
	await resetCy.click();
	const resetRequest = await asked;
	await expect(link).not.toHaveText(old);
	const address = (await link.textContent()) ?? "";

	// An admin who sends the same request for the owner doesn't get a link.
	const cy = await cys.newPage();
	await cy.goto("/people");
	await expect(
		cy.getByRole("button", { name: /^Reset the password/ }),
	).toBeHidden();
	const owner = (await cy.content()).match(
		/userId\\?":\\?"([^"\\]+)\\?",\\?"name\\?":\\?"Ada/,
	)?.[1];
	if (!owner) throw new Error("The page doesn't say who the owner is.");
	const { "next-action": action = "", "content-type": type = "" } =
		resetRequest.headers();
	const refused = await cys.request.post("/people", {
		headers: {
			"next-action": action,
			"content-type": type,
			origin: baseURL,
		},
		data: JSON.stringify([owner]),
	});
	const answer = await refused.text();
	expect(answer).toContain("Only someone with access to the server");
	expect(answer).not.toContain("/reset/");

	const visit = await browser.newContext();
	const tab = await visit.newPage();
	await tab.goto(old);
	await expect(tab.getByText("doesn't work any more")).toBeVisible();
	await tab.goto(address);
	await tab.getByLabel("New password").fill("the second password");
	await tab.getByRole("button", { name: "Save password" }).click();
	await expect(tab.getByRole("heading", { name: "Sign in" })).toBeVisible();
	await tab.goto(address);
	await expect(tab.getByText("doesn't work any more")).toBeVisible();

	expect(await signIn("cy@example.com", first)).toBe(401);
	expect(await signIn("cy@example.com", "the second password")).toBe(200);
	// Whoever was signed in with the old password is out.
	await cy.goto("/");
	await expect(cy).toHaveURL(/sign-in/);
	await cys.close();

	// The owner gets a link from the server itself.
	await expect(resetOnServer(baseURL, "nobody@example.com")).rejects.toThrow(
		"Nobody here has the email",
	);
	const printed = await resetOnServer(baseURL, "Ada@example.com");
	await tab.goto(printed.match(/http\S+/)?.[0] ?? "");
	await expect(tab.getByText("For ada@example.com.")).toBeVisible();
	await tab.getByLabel("New password").fill("a brand new password");
	await tab.getByRole("button", { name: "Save password" }).click();
	await expect(tab.getByRole("heading", { name: "Sign in" })).toBeVisible();
	expect(await signIn(ACCOUNT.email, ACCOUNT.password)).toBe(401);
	expect(await signIn(ACCOUNT.email, "a brand new password")).toBe(200);
	await visit.close();
});
