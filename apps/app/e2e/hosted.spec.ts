import { type Browser, expect, type Page, test } from "@playwright/test";

// Runs against a real Clerk development application. Clerk sends no email to
// these addresses, and always takes the same code for them.
const CODE = "424242";
const run = Date.now();
const emailOf = (name: string) => `${name}${run}+clerk_test@example.com`;

async function clerk(path: string, method = "GET") {
	const response = await fetch(`https://api.clerk.com/v1${path}`, {
		method,
		headers: { authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` },
	});
	if (!response.ok) throw new Error(`Clerk answered ${response.status}`);
	return response.json();
}

test.afterAll(async () => {
	for (const name of ["ada", "eve", "pam"]) {
		const query = new URLSearchParams({ email_address: emailOf(name) });
		for (const { id } of await clerk(`/users?${query}`)) {
			const { data } = await clerk(`/users/${id}/organization_memberships`);
			for (const { organization } of data) {
				await clerk(`/organizations/${organization.id}`, "DELETE");
			}
			await clerk(`/users/${id}`, "DELETE");
		}
	}
});

async function signUp(
	browser: Browser,
	name: string,
	from = "/",
): Promise<Page> {
	const context = await browser.newContext();
	const page = await context.newPage();
	await page.goto(from);
	await page.getByLabel("Email address").fill(emailOf(name));
	await page.getByRole("button", { name: "Continue", exact: true }).click();
	await page
		.getByLabel("Password", { exact: true })
		.fill(`${name} ${run} pass`);
	await page.getByRole("button", { name: "Continue", exact: true }).click();
	await page.getByLabel(/verification code/i).pressSequentially(CODE);
	await page.getByRole("link", { name: "Dashboards" }).waitFor({
		timeout: 20_000,
	});
	return page;
}

test("people sign in with Clerk, and teams stay apart", async ({
	browser,
	request,
}) => {
	test.setTimeout(60_000);
	const [ada, eve] = await Promise.all([
		signUp(browser, "ada"),
		signUp(browser, "eve"),
	]);

	await expect(ada).toHaveURL("/");
	await ada.getByRole("button", { name: "Start with the example" }).click();
	await expect(ada).toHaveURL(/\/dashboards\//);
	const theirs = await eve.goto(ada.url());
	expect(theirs?.status()).toBe(404);
	await eve.goto("/");
	await expect(eve.getByText("Make your first dashboard")).toBeVisible();

	await ada.goto("/screens");
	await expect(ada.getByRole("heading", { name: "Screens" })).toBeVisible();
	await ada.getByRole("link", { name: "People" }).click();
	await expect(ada.getByText(emailOf("ada")).first()).toBeVisible();
	await expect(ada.getByRole("button", { name: "Invite" })).toBeVisible();

	// Our own accounts would be a way around Clerk.
	const own = await request.post("/api/auth/sign-up/email", {
		data: { name: "Mal", email: "mal@example.com", password: "long enough 1" },
	});
	expect(own.status()).toBe(404);
	expect((await request.get("/join/anything")).status()).toBe(404);
	expect((await request.get("/reset/anything")).status()).toBe(404);
	expect((await request.get("/api/values?id=x")).status()).toBe(401);

	await ada.goto("/");
	await ada.getByRole("button", { name: /user (button|menu)/i }).click();
	await ada.getByRole("button", { name: "Sign out" }).click();
	await expect(ada).toHaveURL(/\/sign-in/);
	await ada.goto("/data");
	await expect(ada).toHaveURL(/\/sign-in/);
});

test("the code of a screen is still there after signing up", async ({
	browser,
}) => {
	test.setTimeout(60_000);
	const page = await signUp(browser, "pam", "/pair?code=K7M4QX");
	await expect(page).toHaveURL(/\/screens\?code=K7M4QX$/);
	await expect(page.getByRole("textbox", { name: "Code" })).toHaveValue(
		"K7M 4QX",
	);
});
