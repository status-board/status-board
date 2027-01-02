/**
 * Vite settings that swap React Native for its browser version. The app makes the
 * same swaps in its next.config.ts.
 */
export const webResolve = {
	alias: [
		{
			find: /^react-native$/,
			replacement: "@status-board/widgets/react-native",
		},
		{
			find: /^react-native-svg$/,
			replacement: "react-native-svg/lib/module/ReactNativeSVG.web.js",
		},
		{
			find: /^@react-native\/assets-registry\/registry$/,
			replacement: "react-native-web/dist/modules/AssetRegistry",
		},
	],
	extensions: [".web.js", ".js", ".ts", ".tsx"],
};
