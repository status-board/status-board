#!/usr/bin/env node
// Some servers still come with an older Node, which can't load the rest.
if (Number.parseInt(process.versions.node, 10) < 22) {
	console.error(
		`This needs Node 22 or later, and you have ${process.versions.node}. Get a newer one from https://nodejs.org.`,
	);
	process.exit(1);
}

import("../src/main.js").then(async ({ main }) => {
	process.exitCode = await main(process.argv.slice(2));
});
