import { Client } from "pg";

/** The address of the database that e2e/server.ts made for this server. */
export async function databaseOf(baseURL: string | undefined): Promise<string> {
	if (!baseURL) throw new Error("Set baseURL in playwright.config.ts.");
	const url = new URL(
		process.env.TEST_DATABASE_URL ??
			"postgres://postgres:postgres@127.0.0.1:5432/postgres",
	);
	const client = new Client({ connectionString: url.href });
	await client.connect();
	const { rows } = await client.query(
		"SELECT datname FROM pg_database WHERE datname LIKE $1 ORDER BY oid DESC",
		[`status_board_e2e_${new URL(baseURL).port}_%`],
	);
	await client.end();
	url.pathname = `/${rows[0].datname}`;
	return url.href;
}
