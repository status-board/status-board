import { defineConfig, devices } from "@playwright/test";

/**
 * Checks that a server keeps its data. CI says which files to run and when, and
 * starts the servers, see "upgrade" in .github/workflows/ci.yml.
 */
export default defineConfig({
	testDir: ".",
	outputDir: "../test-results/upgrade",
	forbidOnly: !!process.env.CI,
	fullyParallel: true,
	workers: 3,
	reporter: "list",
	timeout: 90_000,
	use: {
		...devices["Desktop Chrome"],
		viewport: { width: 1440, height: 900 },
		baseURL: process.env.STATUS_BOARD_URL ?? "http://localhost:3000",
		actionTimeout: 5000,
		trace: "retain-on-failure",
	},
});
