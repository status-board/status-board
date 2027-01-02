import { Pool } from "pg";
import { createHttp } from "./connectors/http.ts";
import { createVault } from "./crypto.ts";
import { createDashboards } from "./dashboards.ts";
import { createDatasets } from "./datasets.ts";
import { createDb } from "./prisma/db.ts";
import { createHealth } from "./refreshing.ts";
import { report } from "./report.ts";
import { createScreens } from "./screens.ts";

export { TOKEN } from "./connectors/index.ts";
export { blankDashboard } from "./dashboards.ts";
export { type DatasetInput, datasetInput } from "./datasets.ts";
export { isConflict, isUserError, UserError } from "./errors.ts";
export { migrate } from "./migrate.ts";
export { createRefresher, startWorker } from "./worker.ts";

export type Settings = {
	databaseUrl: string;
	/** Encrypts saved headers and tokens. Changing it makes them unreadable. */
	secret: string;
	/** Lets datasets read addresses inside the server's own network. */
	allowPrivateNetwork?: boolean;
};

export function createCore({
	databaseUrl,
	secret,
	allowPrivateNetwork = false,
}: Settings) {
	const pool = new Pool({ connectionString: databaseUrl });
	// Without this, a dropped idle connection would stop the whole server.
	pool.on("error", (error) => report("connection_lost", error));
	const db = createDb(pool);
	const http = createHttp({ allowPrivateNetwork });
	const dashboards = createDashboards(db);
	const datasets = createDatasets(db, createVault(secret), http, dashboards);
	return {
		health: createHealth(pool),
		pool,
		dashboards,
		datasets,
		screens: createScreens(db, dashboards, datasets),
		async close() {
			await db.close();
			await http.close();
			if (!pool.ended) await pool.end();
		},
	};
}

export type Core = ReturnType<typeof createCore>;
