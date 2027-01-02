import "server-only";
import { type Core, createCore } from "@status-board/server";
import { attachDatabasePool } from "@vercel/functions";
import { settings } from "./settings";

// Development reloads this file often, and each copy would open its own pool.
const shared = globalThis as { statusBoardCore?: Core };

export function core(): Core {
	if (!shared.statusBoardCore) {
		shared.statusBoardCore = createCore(settings());
		// Otherwise a paused server would keep its connections to the database.
		if (settings().serverless) attachDatabasePool(shared.statusBoardCore.pool);
	}
	return shared.statusBoardCore;
}
