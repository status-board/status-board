import { defineConfig } from "vitest/config";
import { webResolve } from "./web.ts";

// The calendar and clock show local time, so the tests need a known time zone.
process.env.TZ = "America/New_York";

export default defineConfig({
	define: { __DEV__: "false" },
	resolve: webResolve,
	// Run through Vite so that the aliases also apply inside them.
	test: { server: { deps: { inline: [/react-native/] } } },
});
