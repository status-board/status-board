import { tmpdir } from "node:os";
import { join } from "node:path";

export const ACCOUNT = {
	name: "Ada",
	email: "ada@example.com",
	password: "a long password",
};

/** What source.ts wants to see before it answers. */
export const HEADER = { name: "X-Api-Key", value: "open-sesame" };

export const PUBLISHED = "Open from nine";
export const DRAFT = "Closed on Monday";

/** The browsers of Ada and of the screen, as they were before the upgrade. */
const kept = (name: string) => join(tmpdir(), `status-board-upgrade-${name}`);
export const ADA = kept("ada.json");
export const TV = kept("tv.json");
