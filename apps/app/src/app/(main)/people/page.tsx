import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { listInvitations, listPeople } from "@/lib/auth/people";
import { People } from "./People";

export const metadata: Metadata = { title: "People" };

export default async function Page() {
	const member = await requireMember();
	const [people, invitations] = await Promise.all([
		listPeople(member.orgId),
		listInvitations(member),
	]);
	return (
		<People
			people={people}
			invitations={invitations}
			self={member.userId}
			canInvite={member.canInvite}
		/>
	);
}
