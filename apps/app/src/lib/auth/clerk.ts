import "server-only";
import { auth } from "@clerk/nextjs/server";
import type { Member } from "./index";

/** Clerk keeps the teams. Its sessions last a minute, and are then checked again. */
export async function clerkMember(): Promise<Member | null> {
	const { userId, orgId, orgRole } = await auth();
	if (!userId || !orgId) return null;
	return { userId, orgId, canInvite: orgRole === "org:admin" };
}
