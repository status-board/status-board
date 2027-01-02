import { defineConfig } from "vitest/config";
import { webResolve } from "./web.ts";

export default defineConfig({
	define: { __DEV__: "false" },
	resolve: webResolve,
	// Run through Vite so that the aliases also apply inside them.
	test: { server: { deps: { inline: [/react-native/] } } },
});
