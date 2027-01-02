import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInPage } from "@/app/sign-in/SignInPage";
import { getMember } from "@/lib/auth";
import { codeIn } from "@/lib/pairing";

export const metadata: Metadata = { title: "Add a screen" };

/** The short address that screens show, and that their QR code opens. */
export default async function Page({ searchParams }: PageProps<"/pair">) {
	const form = `/screens?code=${codeIn(await searchParams)}`;
	if (await getMember()) redirect(form);
	return <SignInPage next={form} />;
}
