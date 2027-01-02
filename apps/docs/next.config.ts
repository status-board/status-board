import { createMDX } from "fumadocs-mdx/next";
import type { NextConfig } from "next";

const config: NextConfig = {
	// Otherwise Next.js writes an AGENTS.md file.
	agentRules: false,
	experimental: { agentUpgrade: false },
};

export default createMDX()(config);
