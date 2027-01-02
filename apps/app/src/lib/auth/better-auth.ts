import "server-only";
import { hkdfSync } from "node:crypto";
import { APIError, betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins/organization";
import { PostgresDialect } from "kysely";
import { core } from "../core";
import { settings } from "../settings";

const SCHEMA = "auth";

function create() {
	const { secret, url, openSignUp } = settings();
	return betterAuth({
		appName: "Status Board",
		baseURL: url,
		// Not the same key that encrypts the saved headers and tokens.
		secret: Buffer.from(
			hkdfSync("sha256", secret, "", "status-board sign-in", 32),
		).toString("base64url"),
		database: {
			dialect: new PostgresDialect({ pool: core().pool }),
			type: "postgres",
			schemaName: SCHEMA,
		},
		telemetry: { enabled: false },
		emailAndPassword: { enabled: true, minPasswordLength: 10 },
		databaseHooks: {
			user: {
				create: {
					async before() {
						if (openSignUp || !(await hasUsers())) return;
						throw new APIError("FORBIDDEN", {
							message: "Ask the person who runs this server for an account.",
						});
					},
				},
			},
			session: {
				create: {
					async before(session, context) {
						if (!context) return;
						const { adapter } = context.context;
						const member = await adapter.findOne<{ organizationId: string }>({
							model: "member",
							where: [{ field: "userId", value: session.userId }],
						});
						if (member) {
							return { data: { activeOrganizationId: member.organizationId } };
						}
						// Everyone starts with an organization of their own.
						const user = await adapter.findOne<{ name: string }>({
							model: "user",
							where: [{ field: "id", value: session.userId }],
						});
						const created = await adapter.create<{ id: string }>({
							model: "organization",
							data: {
								name: user?.name ? `${user.name}'s boards` : "My boards",
								slug: session.userId.toLowerCase(),
								createdAt: new Date(),
							},
						});
						await adapter.create({
							model: "member",
							data: {
								organizationId: created.id,
								userId: session.userId,
								role: "owner",
								createdAt: new Date(),
							},
						});
						return { data: { activeOrganizationId: created.id } };
					},
				},
			},
		},
		// Has to be last, see its documentation.
		plugins: [organization(), nextCookies()],
	});
}

type Auth = ReturnType<typeof create>;
let cached: Auth | undefined;

export function auth(): Auth {
	cached ??= create();
	return cached;
}

/** Whether anyone has an account yet. The first visitor sets up the server. */
export async function hasUsers(): Promise<boolean> {
	const { rows } = await core().pool.query(
		`SELECT EXISTS (SELECT 1 FROM "${SCHEMA}"."user") AS found`,
	);
	return rows[0].found;
}

/** Creates or extends the sign-in tables. Safe to run on several servers at once. */
export async function migrateAuth(): Promise<void> {
	const client = await core().pool.connect();
	const LOCK = 7_265_110;
	try {
		await client.query("SELECT pg_advisory_lock($1)", [LOCK]);
		await client.query(`CREATE SCHEMA IF NOT EXISTS "${SCHEMA}"`);
		const { runMigrations } = await getMigrations(auth().options);
		await runMigrations();
	} finally {
		await client.query("SELECT pg_advisory_unlock($1)", [LOCK]);
		client.release();
	}
}
