import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const securityHeaders = [
	{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
	{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
	{ key: "X-Content-Type-Options", value: "nosniff" },
];

const config: NextConfig = {
	// Otherwise Next.js writes an AGENTS.md file.
	agentRules: false,
	experimental: {
		agentUpgrade: false,
		// So that an error in the logs names the function it happened in.
		turbopackMinify: { server: false, client: true },
	},
	poweredByHeader: false,
	// Vercel packs the server in its own way.
	output: process.env.VERCEL ? undefined : "standalone",
	outputFileTracingIncludes: { "/*": ["../../packages/server/migrations/**"] },
	outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
	transpilePackages: [
		"@status-board/schema",
		"@status-board/server",
		"@status-board/widgets",
		"react-native-svg",
		"react-native-web",
	],
	serverExternalPackages: ["@prisma/orm-postgres", "pg", "undici"],
	turbopack: {
		// The same swaps as packages/widgets/web.ts makes for Vite.
		resolveAlias: {
			"react-native": "@status-board/widgets/react-native",
			"react-native-svg": "react-native-svg/lib/module/ReactNativeSVG.web.js",
			"@react-native/assets-registry/registry":
				"react-native-web/dist/modules/AssetRegistry",
		},
		resolveExtensions: [".web.js", ".tsx", ".ts", ".jsx", ".js", ".json"],
	},
	async headers() {
		return [{ source: "/:path*", headers: securityHeaders }];
	},
	async rewrites() {
		// In development the player runs on its own server, so it can hot reload.
		return process.env.NODE_ENV === "development"
			? [
					{
						source: "/screen",
						destination: "http://localhost:3001/screen/",
					},
					{
						source: "/screen/:path*",
						destination: "http://localhost:3001/screen/:path*",
					},
				]
			: [{ source: "/screen", destination: "/screen/index.html" }];
	},
};

export default config;
