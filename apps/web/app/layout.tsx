import type { Metadata, Viewport } from "next";
import { Exo_2 } from "next/font/google";
import type { ReactNode } from "react";
import { SITE } from "./links";
import "./globals.css";

const exo = Exo_2({ subsets: ["latin"], variable: "--font-exo" });

const title = "Status Board: dashboards for the screens on your wall";
const description =
	"Put numbers, charts and lists on a grid in your browser, publish, and any screen with a web browser shows them. Free hosted beta, or run it on your own server.";

export const metadata: Metadata = {
	metadataBase: new URL(SITE),
	title,
	description,
	alternates: { canonical: "/" },
	openGraph: {
		type: "website",
		siteName: "Status Board",
		url: "/",
		title,
		description,
	},
	twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "#dfe5ea" },
		{ media: "(prefers-color-scheme: dark)", color: "#10161c" },
	],
};

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="en" className={exo.variable}>
			<body>{children}</body>
		</html>
	);
}
