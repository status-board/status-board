import type { Metadata } from "next";
import { Exo_2 } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const exo = Exo_2({ subsets: ["latin"], variable: "--font-exo" });

export const metadata: Metadata = {
	metadataBase: new URL("https://status-board.io"),
	title: "Status Board",
	description: "A dashboard builder for the screens on your wall.",
	alternates: { canonical: "/" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="en" className={exo.variable}>
			<body className="bg-white font-sans text-ink antialiased">
				{children}
			</body>
		</html>
	);
}
