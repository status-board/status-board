import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { core } from "../core";
import { settings } from "../settings";
import { auth, roleIn } from "./better-auth";
import { clerkMember, clerkNames } from "./clerk";

/**
 * Who is asking. The rest of the app only knows this, and not which sign-in
 * system it came from.
 */
export type Member = {
	userId: string;
	/** Left out with Clerk, whose own menu shows it. */
	name?: string;
	orgId: string;
	/** May invite and remove people. */
	canInvite: boolean;
};

export const getMember = cache(
	(): Promise<Member | null> =>
		settings().hosted ? clerkMember() : ownMember(),
);

async function ownMember(): Promise<Member | null> {
	const found = await auth().api.getSession({ headers: await headers() });
	const orgId = found?.session.activeOrganizationId;
	if (!found || !orgId) return null;
	const role = await roleIn(orgId, found.user.id);
	if (role === null) return null;
	return {
		userId: found.user.id,
		name: found.user.name,
		orgId,
		canInvite: role !== "member",
	};
}

export async function requireMember(): Promise<Member> {
	return (await getMember()) ?? redirect("/sign-in");
}

/**
 * The names of people by their id. Leaves out those who have no account any more.
 * Only ask for ids that the member may know about.
 */
export async function namesOf(userIds: string[]): Promise<Map<string, string>> {
	const ids = [...new Set(userIds)];
	// Clerk would answer with everyone.
	if (ids.length === 0) return new Map();
	if (settings().hosted) {
		try {
			return await clerkNames(ids);
		} catch (error) {
			// What the names are for is more useful without them than not at all.
			console.error("Clerk didn't give the names", error);
			return new Map();
		}
	}
	const { rows } = await core().pool.query<{ id: string; name: string }>(
		`SELECT "id", "name" FROM "auth"."user" WHERE "id" = ANY($1)`,
		[ids],
	);
	return new Map(rows.map(({ id, name }) => [id, name]));
}
