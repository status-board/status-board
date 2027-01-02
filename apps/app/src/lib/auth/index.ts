import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth, roleIn } from "./better-auth";

/**
 * Who is asking. The rest of the app only knows this, so the hosted version can
 * get it from another sign-in system.
 */
export type Member = {
	userId: string;
	name: string;
	orgId: string;
	/** May invite and remove people. */
	canInvite: boolean;
};

export const getMember = cache(async (): Promise<Member | null> => {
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
});

export async function requireMember(): Promise<Member> {
	return (await getMember()) ?? redirect("/sign-in");
}
