import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Note } from "@/components/ui";
import { findReset } from "@/lib/auth/better-auth";
import { settings } from "@/lib/settings";
import { NewPassword } from "./NewPassword";

export const metadata: Metadata = {
	title: "New password",
	robots: { index: false },
	// The address of this page lets people in.
	referrer: "no-referrer",
};

export default async function Page({
	params,
}: {
	params: Promise<{ token: string }>;
}) {
	if (settings().hosted) notFound();
	const { token } = await params;
	const found = await findReset(token);
	if (!found) {
		return (
			<Note title="This link doesn't work any more">
				It was used, or it is too old. Ask for a new one.
			</Note>
		);
	}
	return <NewPassword token={token} email={found.email} />;
}
