// Updates the database when a deploy to Vercel goes live. A server of your own
// does this when it starts.
import { fileURLToPath } from "node:url";
import { migrate } from "@status-board/server";

if (process.env.VERCEL_ENV !== "production") {
	console.log("Not a production deploy, so the database stays as it is.");
} else {
	// The lock that lets one migration run at a time needs a direct connection,
	// not one that is shared through a pooler.
	const databaseUrl =
		process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
	if (!databaseUrl) throw new Error("DATABASE_URL is missing.");
	const applied = await migrate({
		databaseUrl,
		migrationsDir: fileURLToPath(
			new URL("../../../packages/server/migrations", import.meta.url),
		),
	});
	console.log(`The database is up to date. New migrations: ${applied}.`);
}
