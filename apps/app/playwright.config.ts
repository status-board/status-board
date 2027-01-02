import { defineConfig, devices } from "@playwright/test";

const url = "http://127.0.0.1:3102";

/** Runs against the built app, so build it first. */
export default defineConfig({
	testDir: "e2e",
	outputDir: "test-results",
	forbidOnly: !!process.env.CI,
	// The tests share one server and its first account.
	workers: 1,
	reporter: "list",
	use: {
		...devices["Desktop Chrome"],
		baseURL: url,
		viewport: { width: 1440, height: 900 },
		actionTimeout: 5000,
		trace: "retain-on-failure",
	},
	webServer: {
		command: "node e2e/server.ts",
		url: `${url}/api/health`,
		env: { PORT: "3102", STATUS_BOARD_URL: url },
		// Lets the script remove its database.
		gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
		stdout: "pipe",
	},
});
