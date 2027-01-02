import type { NextConfig } from "next";

const config: NextConfig = {
	// Otherwise Next.js writes an AGENTS.md file.
	agentRules: false,
	experimental: { agentUpgrade: false },
	async redirects() {
		// Short enough to type. The code in the address goes along.
		return [
			{
				source: "/pair",
				destination: "https://app.status-board.io/pair",
				permanent: false,
			},
		];
	},
};

export default config;
