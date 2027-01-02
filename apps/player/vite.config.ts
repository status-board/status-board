import { webResolve } from "@status-board/widgets/web";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
	define: {
		__DEV__: JSON.stringify(mode !== "production"),
		global: "globalThis",
	},
	resolve: webResolve,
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
