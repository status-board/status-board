import "server-only";
import { type Core, createCore } from "@status-board/server";
import { settings } from "./settings";

// Development reloads this file often, and each copy would open its own pool.
const shared = globalThis as { statusBoardCore?: Core };

export function core(): Core {
	shared.statusBoardCore ??= createCore(settings());
	return shared.statusBoardCore;
}
