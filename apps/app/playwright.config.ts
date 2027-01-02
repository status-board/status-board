import { defineConfig, devices } from "@playwright/test";

/** Each file gets a server and an empty database of its own, so they can run together. */
const files = [
	{ name: "whole-path", port: 3102 },
	{ name: "people", port: 3103 },
	{ name: "vercel", port: 3105 },
	{ name: "pair", port: 3107 },
	// Needs the keys of a Clerk development application, so CI leaves it out.
	...(process.env.CLERK_SECRET_KEY ? [{ name: "hosted", port: 3104 }] : []),
].map((file) => ({
	...file,
	// Next.js mixes up 127.0.0.1 and localhost when Clerk passes a request on.
	url: `http://${file.name === "hosted" ? "localhost" : "127.0.0.1"}:${file.port}`,
}));

/** Runs against the built app, so build it first. */
export default defineConfig({
	testDir: "e2e",
	outputDir: "test-results",
	forbidOnly: !!process.env.CI,
	workers: files.length,
	reporter: "list",
	use: {
		...devices["Desktop Chrome"],
		viewport: { width: 1440, height: 900 },
		actionTimeout: 5000,
		trace: "retain-on-failure",
	},
	projects: files.map(({ name, url }) => ({
		name,
		testMatch: `${name}.spec.ts`,
		use: { baseURL: url },
	})),
	webServer: files.map(({ name, port, url }) => ({
		name,
		command: "node e2e/server.ts",
		url: `${url}/api/health`,
		env: {
			PORT: String(port),
			STATUS_BOARD_URL: url,
			NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED: "1",
			...(name !== "hosted" && {
				CLERK_SECRET_KEY: "",
				NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "",
			}),
			// Runs as it does on Vercel. Screens don't sign in, so the keys only
			// have to look real.
			...(name === "vercel" && {
				VERCEL: "1",
				VERCEL_ENV: "production",
				VERCEL_GIT_COMMIT_SHA: "0123abc",
				CLERK_SECRET_KEY: "sk_test_not_a_real_key",
				NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_test_${btoa("example.clerk.accounts.dev$")}`,
			}),
		},
		// Lets the script remove its database.
		gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
		stdout: "pipe",
	})),
});
