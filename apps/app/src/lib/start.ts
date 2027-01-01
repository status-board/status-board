import "server-only";
import { startWorker } from "@status-board/server";
import { migrateAuth } from "./auth/better-auth";
import { core } from "./core";

const shared = globalThis as { stopWorker?: () => Promise<void> };

/** Prepares the sign-in tables, then keeps datasets fresh while the app runs. */
export async function start() {
	await migrateAuth();
	await shared.stopWorker?.();
	shared.stopWorker = startWorker(core().datasets);
}
