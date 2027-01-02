import { expect, test } from "@playwright/test";
import { ADA, DRAFT, HEADER, PUBLISHED, TV } from "./shared";

test.use({ storageState: ADA });

test("an older dashboard and its data can be changed", async ({
	browser,
	page,
}) => {
	await page.goto("/data");
	await page.getByRole("link", { name: "The time" }).click();
	await expect(page.getByText(`Saved: ${HEADER.name}.`)).toBeVisible();

	const tv = await browser.newContext({ storageState: TV });
	const screen = await tv.newPage();
	await screen.goto("/screen");
	await expect(screen.getByText(PUBLISHED)).toBeVisible();

	// The draft was kept too, next to the older version that is on the screen.
	await page.goto("/");
	await page.getByRole("link", { name: "Example" }).click();
	await page.getByRole("button", { name: /^Text, / }).click();
	await expect(
		page.getByRole("textbox", { name: "Text", exact: true }),
	).toHaveValue(DRAFT);
	await page.getByRole("button", { name: "Publish" }).click();
	await expect(screen.getByText(DRAFT)).toBeVisible({ timeout: 12_000 });
	await tv.close();
});
