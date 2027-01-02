// The package carries the repo's own compose file, so there is only one to keep right.
import { copyFileSync, mkdirSync } from "node:fs";

const root = new URL("../../../", import.meta.url);
const dist = new URL("../dist/", import.meta.url);
mkdirSync(dist, { recursive: true });
for (const name of ["compose.yaml", "LICENSE"]) {
	copyFileSync(new URL(name, root), new URL(name, dist));
}
