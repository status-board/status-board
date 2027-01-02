import "server-only";
import { UserError } from "@status-board/server";
import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { core } from "../core";
import { settings } from "../settings";
import { auth, type Invitation } from "./better-auth";
import type { Member } from "./index";
import { createResetLink } from "./reset-link.ts";

export type Person = {
	userId: string;
	name: string;
	email: string;
	role: string;
};

export async function listPeople(orgId: string): Promise<Person[]> {
	const { rows } = await core().pool.query(
		`SELECT u."id" AS "userId", u."name", u."email", m."role"
		 FROM "auth"."member" m JOIN "auth"."user" u ON u."id" = m."userId"
		 WHERE m."organizationId" = $1 ORDER BY m."createdAt"`,
		[orgId],
	);
	return rows;
}

/** The links let people in, so only show them to someone who may invite. */
export async function listInvitations({
	orgId,
	canInvite,
}: Member): Promise<(Invitation & { link: string })[]> {
	if (!canInvite) return [];
	const { rows } = await core().pool.query<Invitation>(
		`SELECT "id", "email", "expiresAt" FROM "auth"."invitation"
		 WHERE "organizationId" = $1 AND "status" = 'pending' AND "expiresAt" > now()
		 ORDER BY "createdAt"`,
		[orgId],
	);
	return rows.map((row) => ({ ...row, link: linkFor(row.id) }));
}

const linkFor = (id: string) => `${settings().url}/join/${id}`;

/** Better Auth checks who is asking, and explains a refusal in its message. */
async function ask<T>(work: (headers: Headers) => Promise<T>): Promise<T> {
	try {
		return await work(await headers());
	} catch (cause) {
		if (!isAPIError(cause)) throw cause;
		throw new UserError(cause.message, { cause });
	}
}

/** Returns the link to send. We can't email it, because servers rarely can. */
export async function invite(
	{ orgId, canInvite }: Member,
	input: { email: string; admin: boolean },
): Promise<string> {
	// Before anything that says who has an account.
	if (!canInvite) throw new UserError("You're not allowed to invite people.");
	const email = input.email.toLowerCase();
	const { rowCount } = await core().pool.query(
		`SELECT 1 FROM "auth"."user" WHERE "email" = $1`,
		[email],
	);
	// Joining would take them away from the dashboards they have now.
	if (rowCount) {
		throw new UserError("Someone with that email already has an account here.");
	}
	const invitation = await ask((headers) =>
		auth().api.createInvitation({
			headers,
			body: {
				email,
				role: input.admin ? "admin" : "member",
				organizationId: orgId,
			},
		}),
	);
	return linkFor(invitation.id);
}

export async function cancelInvitation(invitationId: string): Promise<void> {
	await ask((headers) =>
		auth().api.cancelInvitation({ headers, body: { invitationId } }),
	);
}

/**
 * Returns a link to send. Whoever makes one could use it to become that person,
 * so it isn't for the owner, or for someone who belongs to another team too.
 */
export async function resetPassword(
	{ orgId, canInvite }: Member,
	userId: string,
): Promise<string> {
	if (!canInvite) throw new UserError("You're not allowed to reset passwords.");
	const { rows } = await core().pool.query<{ orgId: string; role: string }>(
		`SELECT "organizationId" AS "orgId", "role" FROM "auth"."member" WHERE "userId" = $1`,
		[userId],
	);
	if (!rows.some((row) => row.orgId === orgId)) {
		throw new UserError("They aren't on this team any more.");
	}
	if (rows.some((row) => row.orgId !== orgId || row.role === "owner")) {
		throw new UserError(
			"Only someone with access to the server can reset this password. The README says how.",
		);
	}
	return createResetLink(core().pool, { userId, url: settings().url });
}

/** Takes away the account too, unless they also belong somewhere else. */
export async function removePerson(
	{ orgId, userId: self }: Member,
	userId: string,
): Promise<void> {
	if (userId === self) throw new UserError("You can't remove yourself.");
	const { rows } = await core().pool.query<{ id: string }>(
		`SELECT "id" FROM "auth"."member" WHERE "organizationId" = $1 AND "userId" = $2`,
		[orgId, userId],
	);
	const member = rows[0];
	if (!member) return;
	await ask((headers) =>
		auth().api.removeMember({
			headers,
			body: { memberIdOrEmail: member.id, organizationId: orgId },
		}),
	);
	const { rowCount } = await core().pool.query(
		`SELECT 1 FROM "auth"."member" WHERE "userId" = $1`,
		[userId],
	);
	// Otherwise they could still sign in, and would get a place of their own.
	if (!rowCount) {
		const { internalAdapter } = await auth().$context;
		await internalAdapter.deleteUser(userId);
	}
}
