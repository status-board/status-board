import { Pool } from "pg";
import { createHttp } from "./connectors/http.ts";
import { createVault } from "./crypto.ts";
import { createDashboards } from "./dashboards.ts";
import { createDatasets } from "./datasets.ts";
import { createLimiter, type Limits } from "./limits.ts";
import { createDb } from "./prisma/db.ts";
import { createHealth } from "./refreshing.ts";
import { report } from "./report.ts";
import { createScreens } from "./screens.ts";

export { TOKEN } from "./connectors/index.ts";
export { blankDashboard } from "./dashboards.ts";
export { type DatasetInput, datasetInput } from "./datasets.ts";
export { isConflict, isTooMany, isUserError, UserError } from "./errors.ts";
export { BETA_LIMITS, type Limits, type Usage } from "./limits.ts";
export { migrate } from "./migrate.ts";
export { createRefresher, startWorker } from "./worker.ts";

export type Settings = {
	databaseUrl: string;
	/** Encrypts saved headers and tokens. Changing it makes them unreadable. */
	secret: string;
	/** Lets datasets read addresses inside the server's own network. */
	allowPrivateNetwork?: boolean;
	/** For each team. Without them, everything is unlimited. */
	limits?: Limits | null;
};

export function createCore({
	databaseUrl,
	secret,
	allowPrivateNetwork = false,
	limits = null,
}: Settings) {
	const pool = new Pool({ connectionString: databaseUrl });
	// Without this, a dropped idle connection would stop the whole server.
	pool.on("error", (error) => report("connection_lost", error));
	const db = createDb(pool);
	const http = createHttp({ allowPrivateNetwork });
	const limiter = createLimiter(db, limits);
	const dashboards = createDashboards(db, limiter);
	const datasets = createDatasets(
		db,
		createVault(secret),
		http,
		dashboards,
		limiter,
	);
	return {
		health: createHealth(pool),
		pool,
		limits: limiter,
		dashboards,
		datasets,
		screens: createScreens(db, dashboards, datasets, limiter),
		async close() {
			await db.close();
			await http.close();
			if (!pool.ended) await pool.end();
		},
	};
}

export type Core = ReturnType<typeof createCore>;
