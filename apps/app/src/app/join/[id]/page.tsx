import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { signOut } from "@/app/actions";
import { SignIn } from "@/app/sign-in/SignIn";
import { Button, Note } from "@/components/ui";
import { getMember } from "@/lib/auth";
import { findInvitation } from "@/lib/auth/better-auth";
import { settings } from "@/lib/settings";

export const metadata: Metadata = {
	title: "Join",
	robots: { index: false },
	// The address of this page lets people in.
	referrer: "no-referrer",
};

export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	if (settings().hosted) notFound();
	const invitation = await findInvitation((await params).id);
	if (!invitation) {
		return (
			<Note title="This invitation doesn't work any more">
				It was used or cancelled, or it is too old. Ask for a new one.
			</Note>
		);
	}
	const member = await getMember();
	if (member) {
		return (
			<Note title={`You are signed in as ${member.name}`}>
				This invitation is for {invitation.email}. To use it, sign out and open
				the link again.
				<form action={signOut} className="mt-5">
					<Button type="submit">Sign out</Button>
				</form>
			</Note>
		);
	}
	const { id, email, team, inviter } = invitation;
	return (
		<SignIn
			firstUser={false}
			canSignUp={false}
			invitation={{ id, email, team, inviter }}
		/>
	);
}
