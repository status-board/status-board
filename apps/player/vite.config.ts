import { webResolve } from "@status-board/widgets/web";
import { defineConfig, type Plugin } from "vite";

const build = Date.now().toString(36);

/** Lets a running player see that there is a newer one. */
const version: Plugin = {
	name: "version",
	generateBundle() {
		this.emitFile({ type: "asset", fileName: "version.txt", source: build });
	},
};

export default defineConfig(({ mode }) => ({
	// The app serves the player here, next to the API it talks to.
	base: "/screen/",
	plugins: [version],
	define: {
		__DEV__: JSON.stringify(mode !== "production"),
		__BUILD__: JSON.stringify(build),
		global: "globalThis",
	},
	resolve: webResolve,
	server: { proxy: { "/api": "http://localhost:3002" } },
	build: {
		// Samsung's 2022 TVs run Chromium 85.
		target: "chrome85",
		rolldownOptions: {
			onwarn(warning, warn) {
				// react-native-web marks files for React Server Components, which aren't used here.
				if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
			},
		},
	},
}));
