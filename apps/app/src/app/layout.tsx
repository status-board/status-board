import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { settings } from "@/lib/settings";
import "./globals.css";

export const metadata: Metadata = {
	title: { default: "Status Board", template: "%s, Status Board" },
	description: "Build dashboards for the screens on your wall.",
};

// Every page depends on who is signed in.
export const dynamic = "force-dynamic";

/** Clerk's forms in our colors, also in the dark. */
const clerkLook = {
	variables: {
		colorPrimary: "var(--color-brand)",
		colorPrimaryForeground: "var(--color-on-brand)",
		colorBackground: "var(--color-panel)",
		colorForeground: "var(--color-ink)",
		colorMutedForeground: "var(--color-muted)",
		colorInput: "var(--color-field)",
		colorInputForeground: "var(--color-ink)",
		colorNeutral: "var(--color-ink)",
		colorDanger: "var(--color-alert)",
		colorSuccess: "var(--color-good)",
		fontFamily: "inherit",
		borderRadius: "0.25rem",
	},
};

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="en">
			<body>
				{settings().hosted ? (
					<ClerkProvider
						signInUrl="/sign-in"
						signInFallbackRedirectUrl="/"
						signUpFallbackRedirectUrl="/"
						afterSignOutUrl="/sign-in"
						appearance={clerkLook}
					>
						{children}
					</ClerkProvider>
				) : (
					children
				)}
			</body>
		</html>
	);
}
