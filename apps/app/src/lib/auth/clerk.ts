import "server-only";
import { auth, clerkClient } from "@clerk/nextjs/server";
import type { Member } from "./index";

/** Clerk keeps the teams. Its sessions last a minute, and are then checked again. */
export async function clerkMember(): Promise<Member | null> {
	const { userId, orgId, orgRole } = await auth();
	if (!userId || !orgId) return null;
	return { userId, orgId, canInvite: orgRole === "org:admin" };
}

/** Clerk doesn't always ask for a name, but it does for an email. */
export async function clerkNames(ids: string[]): Promise<Map<string, string>> {
	const { users } = await clerkClient();
	const { data } = await users.getUserListWithoutCount({
		userId: ids,
		limit: ids.length,
	});
	return new Map(
		data.flatMap((user) => {
			const name = user.fullName || user.primaryEmailAddress?.emailAddress;
			return name ? [[user.id, name]] : [];
		}),
	);
}
