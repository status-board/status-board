import { expect, type Page, test } from "@playwright/test";
import { ACCOUNT, ADA, DRAFT, HEADER, PUBLISHED, TV } from "./shared";

/** Runs against the older version, so it uses the pages as they were then. */
test("an older version gets some data", async ({ browser, page }) => {
	const source = process.env.SOURCE_URL;
	if (!source) throw new Error("Set SOURCE_URL to where source.ts answers.");

	await page.goto("/");
	await page.getByLabel("Your name").fill(ACCOUNT.name);
	await page.getByLabel("Email").fill(ACCOUNT.email);
	await page.getByLabel("Password").fill(ACCOUNT.password);
	await page.getByRole("button", { name: "Create account" }).click();
	await page.getByRole("button", { name: "Start with the example" }).click();

	await page.getByRole("button", { name: /^Open orders, / }).click();
	await page.getByRole("link", { name: "Connect new data" }).click();
	await page.getByLabel("Name", { exact: true }).fill("The time");
	await page.getByRole("radio", { name: /^JSON address/ }).check();
	await page.getByRole("textbox", { name: "Address" }).fill(source);
	await page.getByRole("button", { name: "Add a header" }).click();
	await page.getByLabel("Header name").fill(HEADER.name);
	await page.getByLabel("Header value").fill(HEADER.value);
	await page.getByRole("button", { name: "Load the reply" }).click();
	await page.getByRole("button", { name: /^time: / }).click();
	await page.getByLabel("Refresh").selectOption("Every 30 seconds");
	await page.getByRole("button", { name: "Save" }).click();
	await expect(page).toHaveURL(/\/dashboards\//);

	await write(page, PUBLISHED);
	await page.getByRole("button", { name: "Publish" }).click();
	await expect(page.getByText("Published. Screens change")).toBeVisible();
	await write(page, DRAFT);

	const tv = await browser.newContext();
	const screen = await tv.newPage();
	await screen.goto("/screen");
	const code = await screen
		.getByText(/^[A-Z0-9]{3} [A-Z0-9]{3}$/)
		.textContent();
	await page.goto("/screens");
	await page.getByRole("textbox", { name: "Code" }).fill(code ?? "");
	await page.getByRole("textbox", { name: "Name" }).fill("Lobby");
	await page
		.getByRole("combobox", { name: "Dashboard", exact: true })
		.selectOption("Example");
	await page.getByRole("button", { name: "Add screen" }).click();
	await expect(screen.getByText(PUBLISHED)).toBeVisible({ timeout: 12_000 });

	await page.context().storageState({ path: ADA });
	await tv.storageState({ path: TV });
	await tv.close();
});

async function write(page: Page, text: string) {
	await page.getByRole("button", { name: /^Text, / }).click();
	// The page can still say "Saved" about the change before this one.
	const saved = page.waitForResponse(
		(response) =>
			response.request().method() === "POST" &&
			!!response.request().postData()?.includes(text),
	);
	await page.getByRole("textbox", { name: "Text", exact: true }).fill(text);
	await saved;
	await expect(
		page.getByRole("status").filter({ hasText: "Saved" }),
	).toBeVisible();
}
