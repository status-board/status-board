import type { Metadata } from "next";
import { Exo_2 } from "next/font/google";
import type { ReactNode } from "react";
import { SITE } from "@/lib/site";
import { Provider } from "./Search";
import "./globals.css";

const exo = Exo_2({ subsets: ["latin"], variable: "--font-exo" });

export const metadata: Metadata = {
	metadataBase: new URL(SITE),
	title: { default: "Status Board docs", template: "%s, Status Board docs" },
	openGraph: { siteName: "Status Board docs", type: "website" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		// The theme sets a class on <html> before React starts.
		<html lang="en" className={exo.variable} suppressHydrationWarning>
			<body className="flex min-h-dvh flex-col font-sans antialiased">
				<Provider>{children}</Provider>
			</body>
		</html>
	);
}
