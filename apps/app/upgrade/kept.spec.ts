import { expect, test } from "@playwright/test";
import type { ScreenState } from "@status-board/schema";
import { ACCOUNT, ADA, PUBLISHED, TV } from "./shared";

/** Also runs after going back to the older version, so it leaves everything as it is. */
test.describe("the screen", () => {
	test.use({ storageState: TV });

	test("shows what was published, with new data", async ({ page }) => {
		const started = Date.now();
		// Only a server that can read the saved header gets a newer time.
		const fresh = page.waitForResponse(
			async (response) => {
				if (!response.url().endsWith("/api/screen")) return false;
				if (response.status() !== 200) return false;
				const state: ScreenState = await response.json();
				return (
					state.state === "showing" &&
					Object.values(state.data).some(
						(data) => data.kind === "number" && data.value > started,
					)
				);
			},
			{ timeout: 75_000 },
		);
		await page.goto("/screen");
		await fresh;
		await expect(page.getByText(PUBLISHED)).toBeVisible();
	});
});

test.describe("Ada", () => {
	test.use({ storageState: ADA });

	test("is still signed in", async ({ page }) => {
		await page.goto("/");
		await expect(page.getByRole("link", { name: "Example" })).toBeVisible();
	});
});

test("Ada can sign in with the same password", async ({ page }) => {
	await page.goto("/");
	await page.getByLabel("Email").fill(ACCOUNT.email);
	await page.getByLabel("Password").fill(ACCOUNT.password);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page.getByRole("link", { name: "Example" })).toBeVisible();
});
