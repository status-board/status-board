import "server-only";
import { createRefresher } from "@status-board/server";
import { after } from "next/server";
import { core } from "./core";
import { settings } from "./settings";

const shared = globalThis as { refresher?: () => Promise<void> };

/**
 * Where nothing runs between requests, the ones that ask for data also bring it
 * up to date, after they have been answered.
 */
export function refreshAfter() {
	if (!settings().serverless) return;
	shared.refresher ??= createRefresher(core().datasets);
	after(shared.refresher);
}
