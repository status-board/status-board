import "server-only";
import { join } from "node:path";
import { migrate, startWorker } from "@status-board/server";
import { migrateAuth } from "./auth/better-auth";
import { core } from "./core";
import { settings } from "./settings";

const shared = globalThis as { stopWorker?: () => Promise<void> };

// Next.js always runs from this app's folder, also when it is built.
const migrationsDir = join(process.cwd(), "../../packages/server/migrations");

async function prepare() {
	await migrate({ databaseUrl: settings().databaseUrl, migrationsDir });
	if (!settings().hosted) await migrateAuth();
	await shared.stopWorker?.();
	shared.stopWorker = startWorker(core().datasets);
}

/** Brings the database up to date, then keeps datasets fresh while the app runs. */
export async function start() {
	try {
		await prepare();
	} catch (error) {
		// Next.js would stay up and answer every request with an error. This way
		// whatever runs the server notices, and can start it again.
		console.error("Status Board couldn't start.", error);
		process.exit(1);
	}
}
