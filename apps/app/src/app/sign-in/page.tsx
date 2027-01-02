import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { hasUsers } from "@/lib/auth/better-auth";
import { settings } from "@/lib/settings";
import { SignIn } from "./SignIn";

export const metadata: Metadata = { title: "Sign in" };

export default async function Page() {
	if (await getMember()) redirect("/");
	return (
		<SignIn firstUser={!(await hasUsers())} canSignUp={settings().openSignUp} />
	);
}
