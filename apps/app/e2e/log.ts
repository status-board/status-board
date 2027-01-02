import { tmpdir } from "node:os";
import { join } from "node:path";

/** Where e2e/server.ts keeps what the server on this port writes down. */
export const logOf = (port: number | string) =>
	join(tmpdir(), `status-board-e2e-${port}.log`);
