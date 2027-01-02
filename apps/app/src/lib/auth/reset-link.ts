// The server's own command uses this file as it is, so it can't import from the app.
import { randomBytes } from "node:crypto";

type Database = {
	query(sql: string, values: unknown[]): Promise<unknown>;
};

/**
 * Makes a link that lets someone choose a new password once, within a day.
 * Links from before stop working. The sign-in library looks for these rows.
 */
export async function createResetLink(
	database: Database,
	{ userId, url }: { userId: string; url: string },
): Promise<string> {
	const token = randomBytes(32).toString("base64url");
	await database.query(
		`DELETE FROM "auth"."verification"
		 WHERE "value" = $1 AND "identifier" LIKE 'reset-password:%'`,
		[userId],
	);
	await database.query(
		`INSERT INTO "auth"."verification"
		   ("id", "identifier", "value", "expiresAt", "createdAt", "updatedAt")
		 VALUES ($1, $2, $3, now() + interval '1 day', now(), now())`,
		[randomBytes(16).toString("hex"), `reset-password:${token}`, userId],
	);
	return `${url}/reset/${token}`;
}
