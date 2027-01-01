import { join } from "node:path";

/** Vite settings that swap React Native for its browser version. */
export const webResolve = {
	alias: [
		{ find: /^react-native$/, replacement: "react-native-web" },
		{
			find: /^react-native-svg$/,
			replacement: "react-native-svg/lib/module/ReactNativeSVG.web.js",
		},
		{
			find: /^@react-native\/assets-registry\/registry$/,
			replacement: "react-native-web/dist/modules/AssetRegistry",
		},
		// react-native-svg skips these on the web, but bundlers still read them.
		{
			find: /^.*\/fabric\/NativeSvg\w+$/,
			replacement: join(import.meta.dirname, "empty.ts"),
		},
	],
	extensions: [".web.js", ".js", ".ts", ".tsx"],
};
