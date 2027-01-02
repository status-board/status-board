import { createPostgresControlClient } from "@prisma/orm-postgres/control";
import { Client } from "pg";
import contract from "./prisma/contract.json" with { type: "json" };

const LOCK = 7_265_111;

type Options = {
	databaseUrl: string;
	/** Where this package's `migrations` folder is, which a bundler can't know. */
	migrationsDir: string;
};

/** Brings the tables up to date. Safe to run on several servers at once. */
export async function migrate({ databaseUrl, migrationsDir }: Options) {
	const lock = new Client({ connectionString: databaseUrl });
	const control = createPostgresControlClient({ connection: databaseUrl });
	await lock.connect();
	try {
		// Held until the connection closes.
		await lock.query("SELECT pg_advisory_lock($1)", [LOCK]);
		const result = await control.migrate({
			contract,
			migrationsDir,
			connection: databaseUrl,
			// Only used in Prisma's advice about what to run after a failure.
			invocation: {
				cwd: process.cwd(),
				configPath: undefined,
				dbGiven: false,
			},
		});
		if (!result.ok) throw result.failure;
		return result.value.migrationsApplied;
	} finally {
		await control.close();
		await lock.end();
	}
}
