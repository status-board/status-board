import { defineConfig } from "fumadocs-mdx/config";

export default defineConfig({
	mdxOptions: {
		// Otherwise search results show the tags of callouts and cards.
		remarkStructureOptions: { filterElement: () => false },
	},
});
