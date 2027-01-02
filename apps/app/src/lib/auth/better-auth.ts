import "server-only";
import { hkdfSync } from "node:crypto";
import { APIError, betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins/organization";
import { PostgresDialect } from "kysely";
import { addressHeader } from "../address";
import { core } from "../core";
import { settings } from "../settings";
import { INVITATION_HEADER } from "./invitation";

const SCHEMA = "auth";
const INVITATION_DAYS = 7;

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
		advanced: { ipAddress: { ipAddressHeaders: [addressHeader()] } },
		emailAndPassword: {
			enabled: true,
			minPasswordLength: 10,
			revokeSessionsOnPasswordReset: true,
		},
		databaseHooks: {
			user: {
				create: {
					async before(user, context) {
						const invitation = context?.headers?.get(INVITATION_HEADER);
						if (invitation) {
							if (await spendInvitation(invitation, user.email)) return;
							throw new APIError("FORBIDDEN", { message: UNUSABLE });
						}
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
						const invited = await usedInvitation(
							context.headers?.get(INVITATION_HEADER),
							session.userId,
						);
						if (invited) {
							await adapter.create({
								model: "member",
								data: {
									...invited,
									userId: session.userId,
									createdAt: new Date(),
								},
							});
							return { data: { activeOrganizationId: invited.organizationId } };
						}
						// Everyone else starts with an organization of their own.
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
		plugins: [
			organization({
				invitationExpiresIn: INVITATION_DAYS * 24 * 60 * 60,
				cancelPendingInvitationsOnReInvite: true,
			}),
			nextCookies(),
		],
	});
}

type Auth = ReturnType<typeof create>;
let cached: Auth | undefined;

export function auth(): Auth {
	// A way in that Clerk doesn't know about would be a hole.
	if (settings().hosted) throw new Error("Clerk handles signing in here.");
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

const UNUSABLE =
	"This invitation was used or cancelled, or it is too old. Ask for a new one.";

const PENDING = `i."status" = 'pending' AND i."expiresAt" > now()`;

export type Invitation = {
	id: string;
	email: string;
	expiresAt: Date;
};

/** Whoever holds the link may see this, so it only works while it can be used. */
export async function findInvitation(
	id: string,
): Promise<(Invitation & { team: string; inviter: string }) | null> {
	const { rows } = await core().pool.query(
		`SELECT i."id", i."email", i."expiresAt", o."name" AS "team", u."name" AS "inviter"
		 FROM "${SCHEMA}"."invitation" i
		 JOIN "${SCHEMA}"."organization" o ON o."id" = i."organizationId"
		 JOIN "${SCHEMA}"."user" u ON u."id" = i."inviterId"
		 WHERE i."id" = $1 AND ${PENDING}`,
		[id],
	);
	return rows[0] ?? null;
}

/** Knowing the address isn't enough, and each invitation works once. */
async function spendInvitation(id: string, email: string): Promise<boolean> {
	const { rowCount } = await core().pool.query(
		`UPDATE "${SCHEMA}"."invitation" i SET "status" = 'accepted'
		 WHERE i."id" = $1 AND i."email" = $2 AND ${PENDING}`,
		[id, email.toLowerCase()],
	);
	return rowCount === 1;
}

/** Where the invitation that this person just used leads. */
async function usedInvitation(
	id: string | null | undefined,
	userId: string,
): Promise<{ organizationId: string; role: string } | null> {
	if (!id) return null;
	const { rows } = await core().pool.query(
		`SELECT i."organizationId", i."role" FROM "${SCHEMA}"."invitation" i
		 JOIN "${SCHEMA}"."user" u ON u."email" = i."email"
		 WHERE i."id" = $1 AND u."id" = $2 AND i."status" = 'accepted'`,
		[id, userId],
	);
	return rows[0] ?? null;
}

/** A session outlives a membership, so this has to be asked every time. */
export async function roleIn(
	orgId: string,
	userId: string,
): Promise<string | null> {
	const { rows } = await core().pool.query(
		`SELECT "role" FROM "${SCHEMA}"."member"
		 WHERE "organizationId" = $1 AND "userId" = $2`,
		[orgId, userId],
	);
	return rows[0]?.role ?? null;
}

/** Whose password this link changes, while it still works. */
export async function findReset(
	token: string,
): Promise<{ email: string } | null> {
	const { rows } = await core().pool.query(
		`SELECT u."email" FROM "${SCHEMA}"."verification" v
		 JOIN "${SCHEMA}"."user" u ON u."id" = v."value"
		 WHERE v."identifier" = $1 AND v."expiresAt" > now()`,
		[`reset-password:${token}`],
	);
	return rows[0] ?? null;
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
