import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { SignInPage } from "./SignInPage";

export const metadata: Metadata = { title: "Sign in" };

export default async function Page() {
	if (await getMember()) redirect("/");
	return <SignInPage />;
}
