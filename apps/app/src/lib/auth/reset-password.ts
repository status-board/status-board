// Run on the server itself, for an owner who can't sign in:
// node apps/app/reset-password.ts ada@example.com
import { Client } from "pg";
import { createResetLink } from "./reset-link.ts";

const email = process.argv[2]?.toLowerCase();
const { DATABASE_URL, STATUS_BOARD_URL = "http://localhost:3002" } =
	process.env;

const client = new Client({ connectionString: DATABASE_URL });
await client.connect();
try {
	const { rows } = await client.query<{ id: string; email: string }>(
		`SELECT "id", "email" FROM "auth"."user" ORDER BY "createdAt"`,
	);
	const user = rows.find((row) => row.email === email);
	if (user) {
		const url = new URL(STATUS_BOARD_URL).origin;
		const link = await createResetLink(client, { userId: user.id, url });
		console.log(`Open this within a day to choose a new password:\n${link}`);
	} else {
		console.error(
			email
				? `Nobody here has the email ${email}.`
				: "Say whose password to reset, by email.",
		);
		console.error(`Accounts: ${rows.map((row) => row.email).join(", ")}`);
		process.exitCode = 1;
	}
} finally {
	await client.end();
}
