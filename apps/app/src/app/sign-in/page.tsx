import { SignIn as ClerkSignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { hasUsers } from "@/lib/auth/better-auth";
import { settings } from "@/lib/settings";
import { SignIn } from "./SignIn";

export const metadata: Metadata = { title: "Sign in" };

export default async function Page() {
	if (await getMember()) redirect("/");
	if (settings().hosted) {
		return (
			<main className="flex min-h-dvh items-center justify-center px-5 py-10">
				<ClerkSignIn routing="hash" withSignUp />
			</main>
		);
	}
	return (
		<SignIn firstUser={!(await hasUsers())} canSignUp={settings().openSignUp} />
	);
}
